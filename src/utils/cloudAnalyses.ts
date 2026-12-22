import { supabase } from './supabaseClient';

export interface UserProfile {
  id: string;
  username: string;
  lichessUsername?: string | null;
  lichessLinkedAt?: string | null;
}

export interface StoredAnalysisSummary {
  id: string;
  title: string;
  depth: number;
  move_count: number;
  white_accuracy: number;
  black_accuracy: number;
  created_at: string;
}

export interface StoredAnalysisFull extends StoredAnalysisSummary {
  pgn: string;
  start_fen: string;
  headers_json: Record<string, string | null>;
  start_eval_json: {
    winPctWhite: number;
    evalText: string;
  };
  moves_json: any[];
}

export const USERNAME_REGEX = /^[A-Za-z0-9_]{3,24}$/;
export const MAX_SAVED_ANALYSES = 100;

export function usernameToAuthEmail(username: string): string {
  return `${username.trim().toLowerCase()}@users.sparkfish.invalid`;
}

export function validateUsername(raw: string): string | null {
  const trimmed = raw.trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return trimmed.length === 0 ? 'empty' : 'invalid';
  }
  return null;
}

export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('id, username, lichess_username, lichess_linked_at')
    .eq('id', session.user.id)
    .maybeSingle();

  if (data?.username) {
    return {
      id: data.id,
      username: data.username,
      lichessUsername: data.lichess_username ?? null,
      lichessLinkedAt: data.lichess_linked_at ?? null,
    };
  }

  // Fallback display name derived from synthetic email prefix
  const email = session.user.email || '';
  const fallbackName = email.includes('@') ? email.split('@')[0] : 'user';
  return {
    id: session.user.id,
    username: fallbackName,
    lichessUsername: null,
    lichessLinkedAt: null,
  };
}

export async function linkLichessAccount(
  lichessUsername: string
): Promise<UserProfile> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    throw new Error('NOT_AUTHENTICATED');
  }

  const clean = lichessUsername.trim();
  const linkedAt = new Date().toISOString();

  const { data, error } = await supabase
    .from('profiles')
    .update({
      lichess_username: clean,
      lichess_linked_at: linkedAt,
    })
    .eq('id', session.user.id)
    .select('id, username, lichess_username, lichess_linked_at')
    .single();

  if (error) throw error;
  return {
    id: data.id,
    username: data.username,
    lichessUsername: data.lichess_username ?? null,
    lichessLinkedAt: data.lichess_linked_at ?? null,
  };
}

export async function unlinkLichessAccount(): Promise<UserProfile> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    throw new Error('NOT_AUTHENTICATED');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({
      lichess_username: null,
      lichess_linked_at: null,
    })
    .eq('id', session.user.id)
    .select('id, username, lichess_username, lichess_linked_at')
    .single();

  if (error) throw error;
  return {
    id: data.id,
    username: data.username,
    lichessUsername: data.lichess_username ?? null,
    lichessLinkedAt: data.lichess_linked_at ?? null,
  };
}

export async function registerWithUsername(
  rawUsername: string,
  password: string
): Promise<UserProfile> {
  const username = rawUsername.trim();
  if (!USERNAME_REGEX.test(username)) {
    throw new Error('USERNAME_INVALID');
  }
  if (password.length < 6) {
    throw new Error('PASSWORD_TOO_SHORT');
  }

  const email = usernameToAuthEmail(username);
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });

  if (error) {
    if (error.message.toLowerCase().includes('already')) {
      throw new Error('USERNAME_TAKEN');
    }
    throw error;
  }

  if (!data.user) {
    throw new Error('SIGNUP_FAILED');
  }

  if (!data.session) {
    throw new Error('EMAIL_CONFIRM_ENABLED');
  }

  const { error: profileError } = await supabase.from('profiles').insert({
    id: data.user.id,
    username,
  });

  if (profileError) {
    if (profileError.code === '23505') {
      throw new Error('USERNAME_TAKEN');
    }
    throw profileError;
  }

  return { id: data.user.id, username };
}

export async function signInWithUsername(
  rawUsername: string,
  password: string
): Promise<UserProfile> {
  const username = rawUsername.trim();
  if (!USERNAME_REGEX.test(username)) {
    throw new Error('USERNAME_INVALID');
  }
  const email = usernameToAuthEmail(username);

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const profile = await getCurrentUserProfile();
  return profile || { id: data.user.id, username };
}

export async function signOutAccount(): Promise<void> {
  await supabase.auth.signOut();
}

export async function listCloudAnalyses(): Promise<StoredAnalysisSummary[]> {
  const { data, error } = await supabase
    .from('pgn_analyses')
    .select(
      'id, title, depth, move_count, white_accuracy, black_accuracy, created_at'
    )
    .order('created_at', { ascending: false })
    .limit(MAX_SAVED_ANALYSES);

  if (error) throw error;
  return (data || []) as StoredAnalysisSummary[];
}

export async function getCloudAnalysisById(
  id: string
): Promise<StoredAnalysisFull> {
  const { data, error } = await supabase
    .from('pgn_analyses')
    .select(
      'id, title, pgn, start_fen, depth, move_count, white_accuracy, black_accuracy, headers_json, start_eval_json, moves_json, created_at'
    )
    .eq('id', id)
    .single();

  if (error) throw error;
  return data as StoredAnalysisFull;
}

export async function saveCloudAnalysis(input: {
  title: string;
  pgn: string;
  startFen: string;
  depth: number;
  moveCount: number;
  whiteAccuracy: number;
  blackAccuracy: number;
  headers: Record<string, string | null>;
  startEval: { winPctWhite: number; evalText: string };
  moves: any[];
}): Promise<StoredAnalysisSummary> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.user) {
    throw new Error('NOT_AUTHENTICATED');
  }

  const safeTitle = input.title.trim().slice(0, 120) || 'SparkFish Analysis';

  const { data, error } = await supabase
    .from('pgn_analyses')
    .insert({
      user_id: session.user.id,
      title: safeTitle,
      pgn: input.pgn,
      start_fen: input.startFen,
      depth: input.depth,
      move_count: input.moveCount,
      white_accuracy: input.whiteAccuracy,
      black_accuracy: input.blackAccuracy,
      headers_json: input.headers,
      start_eval_json: input.startEval,
      moves_json: input.moves,
    })
    .select(
      'id, title, depth, move_count, white_accuracy, black_accuracy, created_at'
    )
    .single();

  if (error) {
    if (error.message && error.message.includes('LIMIT_REACHED')) {
      throw new Error('LIMIT_REACHED');
    }
    throw error;
  }

  return data as StoredAnalysisSummary;
}

export async function deleteCloudAnalysis(id: string): Promise<void> {
  const { error } = await supabase.from('pgn_analyses').delete().eq('id', id);
  if (error) throw error;
}
