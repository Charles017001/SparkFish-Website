import { Chess } from 'chess.js';
import { getLichessAccessToken } from './lichessOAuth';

export type LichessPuzzleDifficulty =
  | 'easiest'
  | 'easier'
  | 'normal'
  | 'harder'
  | 'hardest';

export interface LichessPuzzle {
  id: string;
  rating: number;
  plays: number;
  initialPly: number;
  solution: string[]; // UCI moves (e.g. ["e2e4", "e7e5", ...])
  themes: string[];
  gameId: string;
  gamePgn: string;
  startFen: string;
  playerColor: 'w' | 'b';
  opponentLastMove: { from: string; to: string } | null;
}

interface RawLichessPuzzleResponse {
  game?: {
    id?: string;
    pgn?: string;
  };
  puzzle?: {
    id?: string;
    rating?: number;
    plays?: number;
    initialPly?: number;
    solution?: string[];
    themes?: string[];
  };
}

function buildPuzzleFromResponse(raw: RawLichessPuzzleResponse): LichessPuzzle {
  const puzzle = raw.puzzle;
  const game = raw.game;

  if (!puzzle?.id || !Array.isArray(puzzle.solution) || !game?.pgn) {
    throw new Error('Invalid Lichess puzzle response');
  }

  const initialPly = typeof puzzle.initialPly === 'number' ? puzzle.initialPly : 0;
  const replay = new Chess();

  // Lichess puzzle game.pgn is space-separated SAN moves without headers
  const sanTokens = game.pgn
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && !/^\d+\.+$/.test(tok));

  let opponentLastMove: { from: string; to: string } | null = null;
  const targetPlies = Math.min(sanTokens.length, initialPly + 1);

  for (let i = 0; i < targetPlies; i++) {
    const move = replay.move(sanTokens[i]);
    if (!move) break;
    if (i === targetPlies - 1) {
      opponentLastMove = { from: move.from, to: move.to };
    }
  }

  return {
    id: puzzle.id,
    rating: typeof puzzle.rating === 'number' ? puzzle.rating : 0,
    plays: typeof puzzle.plays === 'number' ? puzzle.plays : 0,
    initialPly,
    solution: puzzle.solution,
    themes: Array.isArray(puzzle.themes) ? puzzle.themes : [],
    gameId: game.id || '',
    gamePgn: game.pgn,
    startFen: replay.fen(),
    playerColor: replay.turn(),
    opponentLastMove,
  };
}

export async function fetchLichessPuzzleRating(
  username: string,
  signal?: AbortSignal
): Promise<number | null> {
  const res = await fetch(
    `https://lichess.org/api/user/${encodeURIComponent(username)}`,
    {
      cache: 'no-store',
      signal,
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    perfs?: { puzzle?: { rating?: number } };
  };
  return typeof data?.perfs?.puzzle?.rating === 'number'
    ? data.perfs.puzzle.rating
    : null;
}

export async function fetchDailyLichessPuzzle(
  signal?: AbortSignal
): Promise<LichessPuzzle> {
  const res = await fetch('https://lichess.org/api/puzzle/daily', {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch daily puzzle (${res.status})`);
  }
  const raw = (await res.json()) as RawLichessPuzzleResponse;
  return buildPuzzleFromResponse(raw);
}

export async function fetchLichessPuzzleById(
  puzzleId: string,
  signal?: AbortSignal
): Promise<LichessPuzzle> {
  const res = await fetch(
    `https://lichess.org/api/puzzle/${encodeURIComponent(puzzleId)}`,
    {
      cache: 'no-store',
      signal,
    }
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch puzzle ${puzzleId} (${res.status})`);
  }
  const raw = (await res.json()) as RawLichessPuzzleResponse;
  return buildPuzzleFromResponse(raw);
}

export async function fetchNextLichessPuzzle(
  options?: {
    angle?: string;
    difficulty?: LichessPuzzleDifficulty;
  },
  signal?: AbortSignal
): Promise<LichessPuzzle> {
  const token = getLichessAccessToken();
  if (!token) {
    throw new Error('LICHESS_TOKEN_MISSING');
  }

  const params = new URLSearchParams();
  if (options?.angle) params.set('angle', options.angle);
  if (options?.difficulty) params.set('difficulty', options.difficulty);
  const query = params.toString();

  const res = await fetch(
    `https://lichess.org/api/puzzle/next${query ? `?${query}` : ''}`,
    {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('LICHESS_PUZZLE_SCOPE_REQUIRED');
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch next puzzle (${res.status})`);
  }
  const raw = (await res.json()) as RawLichessPuzzleResponse;
  return buildPuzzleFromResponse(raw);
}

export interface SubmitPuzzleResult {
  nextPuzzle: LichessPuzzle | null;
  rating: number | null;
}

export async function submitLichessPuzzleAndGetNext(
  input: {
    id: string;
    win: boolean;
    rated: boolean;
    angle?: string;
  },
  signal?: AbortSignal
): Promise<SubmitPuzzleResult> {
  const token = getLichessAccessToken();
  if (!token) {
    throw new Error('LICHESS_TOKEN_MISSING');
  }

  const angle = input.angle || 'mix';
  const res = await fetch(
    `https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle)}?nb=3`,
    {
      method: 'POST',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        solutions: [
          {
            id: input.id,
            win: input.win,
            rated: input.rated,
          },
        ],
      }),
      signal,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('LICHESS_PUZZLE_SCOPE_REQUIRED');
  }
  if (!res.ok) {
    throw new Error(`Failed to submit puzzle (${res.status})`);
  }

  const json = (await res.json()) as {
    puzzles?: RawLichessPuzzleResponse[];
    glicko?: { rating?: number };
  };

  let nextPuzzle: LichessPuzzle | null = null;
  if (Array.isArray(json.puzzles)) {
    for (const candidate of json.puzzles) {
      if (candidate?.puzzle?.id && candidate.puzzle.id !== input.id) {
        try {
          nextPuzzle = buildPuzzleFromResponse(candidate);
          break;
        } catch {
          // try next candidate
        }
      }
    }
  }

  const rating =
    typeof json.glicko?.rating === 'number'
      ? Math.round(json.glicko.rating)
      : null;

  return { nextPuzzle, rating };
}
