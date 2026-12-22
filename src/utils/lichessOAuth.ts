const LICHESS_CLIENT_ID = 'sparkfish-website';
const PKCE_VERIFIER_KEY = 'sf_lichess_pkce_verifier';
const PKCE_STATE_KEY = 'sf_lichess_pkce_state';
const PKCE_REDIRECT_KEY = 'sf_lichess_pkce_redirect';
const LICHESS_TOKEN_STORAGE_KEY = 'sf_lichess_access_token';

export function getLichessAccessToken(): string | null {
  try {
    return localStorage.getItem(LICHESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearLichessAccessToken(): void {
  try {
    localStorage.removeItem(LICHESS_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return base64UrlEncode(new Uint8Array(digest));
}

function getRedirectUri(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

export async function startLichessOAuth(): Promise<void> {
  const verifier = generateRandomString(48);
  const challenge = await sha256Base64Url(verifier);
  const state = generateRandomString(24);
  const redirectUri = getRedirectUri();

  sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(PKCE_STATE_KEY, state);
  sessionStorage.setItem(PKCE_REDIRECT_KEY, redirectUri);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: LICHESS_CLIENT_ID,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    scope: 'puzzle:read puzzle:write',
    state,
  });

  window.location.assign(`https://lichess.org/oauth?${params.toString()}`);
}

export function hasLichessOAuthCallback(): boolean {
  const params = new URLSearchParams(window.location.search);
  return Boolean(params.get('code') && params.get('state'));
}

export async function exchangeLichessOAuthCallback(): Promise<string | null> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const returnedState = params.get('state');
  const oauthError = params.get('error');

  if (oauthError) {
    cleanUrlOAuthParams();
    throw new Error(`Lichess authorization cancelled (${oauthError})`);
  }

  if (!code || !returnedState) {
    return null;
  }

  const savedVerifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
  const savedState = sessionStorage.getItem(PKCE_STATE_KEY);
  const savedRedirect = sessionStorage.getItem(PKCE_REDIRECT_KEY) || getRedirectUri();

  // Clear temporary PKCE state & URL params immediately
  sessionStorage.removeItem(PKCE_VERIFIER_KEY);
  sessionStorage.removeItem(PKCE_STATE_KEY);
  sessionStorage.removeItem(PKCE_REDIRECT_KEY);
  cleanUrlOAuthParams();

  if (!savedVerifier || !savedState || savedState !== returnedState) {
    throw new Error('Invalid OAuth state. Please try linking again.');
  }

  const tokenRes = await fetch('https://lichess.org/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: LICHESS_CLIENT_ID,
      code,
      code_verifier: savedVerifier,
      redirect_uri: savedRedirect,
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw new Error(`Lichess token exchange failed (${tokenRes.status})`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error('No access token returned from Lichess');
  }

  // Keep user's Lichess access token strictly in local browser storage
  // so /api/puzzle/next can be called online without storing tokens in Supabase.
  try {
    localStorage.setItem(LICHESS_TOKEN_STORAGE_KEY, tokenJson.access_token);
  } catch {
    // ignore storage errors
  }

  const accountRes = await fetch('https://lichess.org/api/account', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });

  if (!accountRes.ok) {
    throw new Error(`Failed to read Lichess account (${accountRes.status})`);
  }

  const accountJson = (await accountRes.json()) as {
    username?: string;
    id?: string;
  };
  const username = accountJson.username || accountJson.id;
  if (!username) {
    throw new Error('Lichess account username missing');
  }

  return username;
}

function cleanUrlOAuthParams() {
  const url = new URL(window.location.href);
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
}

export interface LichessImportedGame {
  id: string;
  speed: string;
  status: string;
  winner?: 'white' | 'black';
  createdAt: number;
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  opening?: string;
  pgn: string;
}

export async function fetchLichessUserGames(
  username: string,
  max = 20
): Promise<LichessImportedGame[]> {
  const res = await fetch(
    `https://lichess.org/api/games/user/${encodeURIComponent(
      username
    )}?max=${max}&pgnInJson=true&opening=true`,
    {
      headers: { Accept: 'application/x-ndjson' },
    }
  );

  if (!res.ok) {
    throw new Error(`Failed to fetch Lichess games (${res.status})`);
  }

  const text = await res.text();
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const games: LichessImportedGame[] = [];
  for (const line of lines) {
    try {
      const g = JSON.parse(line);
      if (!g?.id || typeof g.pgn !== 'string' || !g.pgn.trim()) continue;
      games.push({
        id: g.id,
        speed: g.speed || 'standard',
        status: g.status || '',
        winner: g.winner,
        createdAt: typeof g.createdAt === 'number' ? g.createdAt : Date.now(),
        whiteName: g.players?.white?.user?.name || 'Anonymous',
        blackName: g.players?.black?.user?.name || 'Anonymous',
        whiteRating: g.players?.white?.rating,
        blackRating: g.players?.black?.rating,
        opening: g.opening
          ? `${g.opening.eco || ''} ${g.opening.name || ''}`.trim()
          : undefined,
        pgn: g.pgn,
      });
    } catch {
      // ignore malformed lines
    }
  }
  return games;
}
