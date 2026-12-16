import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  ExternalLink,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { playChessSound } from '../utils/chessSounds';
import { AppLang } from './OverviewSection';

interface LichessLiveViewProps {
  lang: AppLang;
  onBack: () => void;
}

type LichessBotId = 'SparkchessEngine' | 'SparkFish-HCE';

interface BotDescriptor {
  id: LichessBotId;
  label: string;
  accentGradient: string;
}

const LIVE_BOTS: BotDescriptor[] = [
  {
    id: 'SparkchessEngine',
    label: 'SparkFish-NNUE',
    accentGradient: 'from-[#F43F5E] via-[#F59E0B] to-[#10B981]',
  },
  {
    id: 'SparkFish-HCE',
    label: 'SparkFish-HCE',
    accentGradient: 'from-[#06B6D4] via-[#3B82F6] to-[#8B5CF6]',
  },
];

interface PlayerMeta {
  name: string;
  title?: string;
  rating?: number;
}

interface LiveGameState {
  gameId: string | null;
  fen: string;
  lastMove: { from: string; to: string } | null;
  white: PlayerMeta;
  black: PlayerMeta;
  wTimeMs: number | null;
  bTimeMs: number | null;
  turns: number;
  isLive: boolean;
  statusName: string;
  winner?: 'white' | 'black';
  timeLabel: string;
}

interface UserStatusResponseItem {
  id: string;
  name?: string;
  online?: boolean;
  playing?: boolean;
  playingId?: string;
}

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function createEmptyGameState(botLabel: string): LiveGameState {
  return {
    gameId: null,
    fen: INITIAL_FEN,
    lastMove: null,
    white: { name: botLabel, title: 'BOT' },
    black: { name: '...', title: 'BOT' },
    wTimeMs: null,
    bTimeMs: null,
    turns: 0,
    isLive: false,
    statusName: 'idle',
    timeLabel: '',
  };
}

function formatClock(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '--:--';
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function parseUciMove(
  lm?: string
): { from: string; to: string } | null {
  if (!lm || lm.length < 4) return null;
  return { from: lm.slice(0, 2), to: lm.slice(2, 4) };
}

function extractTurnFromFen(fen: string): 'w' | 'b' {
  const parts = fen.split(' ');
  return parts[1] === 'b' ? 'b' : 'w';
}

function formatTimeControl(clock?: { initial?: number; increment?: number }): string {
  if (!clock || typeof clock.initial !== 'number') return '';
  const mins = Math.round(clock.initial / 60);
  const inc = typeof clock.increment === 'number' ? clock.increment : 0;
  return `${mins}+${inc}`;
}

function mapStreamPlayer(raw: any, fallback: string): PlayerMeta {
  const name =
    raw?.user?.name ||
    raw?.name ||
    (typeof raw?.aiLevel === 'number' ? `Stockfish L${raw.aiLevel}` : fallback);
  return {
    name,
    title: raw?.user?.title,
    rating: typeof raw?.rating === 'number' ? raw.rating : undefined,
  };
}

interface BotLiveStageProps {
  bot: BotDescriptor;
  activeGameId: string | null;
  online: boolean;
  soundEnabled: boolean;
  onGameEnded: () => void;
}

const BotLiveStage: React.FC<BotLiveStageProps> = ({
  bot,
  activeGameId,
  online,
  soundEnabled,
  onGameEnded,
}) => {
  const [state, setState] = useState<LiveGameState>(() =>
    createEmptyGameState(bot.label)
  );
  const [manualFlip, setManualFlip] = useState(false);

  const prevFenRef = useRef<string>(INITIAL_FEN);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  // Load latest finished game as fallback when idle
  const loadLatestFinishedGame = useCallback(
    async (signal: AbortSignal) => {
      try {
        const res = await fetch(
          `https://lichess.org/api/games/user/${encodeURIComponent(
            bot.id
          )}?max=1&pgnInJson=true&moves=true`,
          {
            headers: { Accept: 'application/x-ndjson' },
            signal,
          }
        );
        if (!res.ok) return;
        const text = await res.text();
        const firstLine = text
          .split('\n')
          .map((l) => l.trim())
          .find(Boolean);
        if (!firstLine) return;
        const g = JSON.parse(firstLine);

        let fen = INITIAL_FEN;
        let lastMove: { from: string; to: string } | null = null;
        let turns = 0;

        if (typeof g.pgn === 'string' && g.pgn.trim()) {
          const chess = new Chess();
          try {
            chess.loadPgn(g.pgn);
            fen = chess.fen();
            const history = chess.history({ verbose: true });
            turns = history.length;
            const last = history[history.length - 1];
            if (last) {
              lastMove = { from: last.from, to: last.to };
            }
          } catch {
            // Keep initial FEN if PGN parse fails
          }
        } else if (typeof g.lastFen === 'string') {
          fen = g.lastFen;
        }

        prevFenRef.current = fen;
        setState({
          gameId: g.id || null,
          fen,
          lastMove,
          white: mapStreamPlayer(g.players?.white, 'White'),
          black: mapStreamPlayer(g.players?.black, 'Black'),
          wTimeMs: null,
          bTimeMs: null,
          turns,
          isLive: false,
          statusName: g.status || 'finished',
          winner: g.winner,
          timeLabel: formatTimeControl(g.clock),
        });
      } catch {
        // Silent fallback
      }
    },
    [bot.id]
  );

  // Stream active game via Lichess public NDJSON endpoint
  useEffect(() => {
    const controller = new AbortController();

    if (!activeGameId) {
      loadLatestFinishedGame(controller.signal);
      return () => controller.abort();
    }

    let retryTimer: number | null = null;

    const connectStream = async () => {
      try {
        const res = await fetch(
          `https://lichess.org/api/stream/game/${encodeURIComponent(
            activeGameId
          )}`,
          {
            headers: { Accept: 'application/x-ndjson' },
            signal: controller.signal,
          }
        );
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line) continue;
            let msg: any;
            try {
              msg = JSON.parse(line);
            } catch {
              continue;
            }

            // Initial full payload has `players`
            if (msg.players) {
              const initialFen = msg.fen || INITIAL_FEN;
              prevFenRef.current = initialFen;
              const statusName = msg.status?.name || 'started';
              const isLive =
                statusName === 'started' || statusName === 'created';

              setState({
                gameId: msg.id || activeGameId,
                fen: initialFen,
                lastMove: parseUciMove(msg.lm),
                white: mapStreamPlayer(msg.players.white, 'White'),
                black: mapStreamPlayer(msg.players.black, 'Black'),
                wTimeMs:
                  typeof msg.wc === 'number' ? msg.wc * 1000 : null,
                bTimeMs:
                  typeof msg.bc === 'number' ? msg.bc * 1000 : null,
                turns: typeof msg.turns === 'number' ? msg.turns : 0,
                isLive,
                statusName,
                winner: msg.winner,
                timeLabel: formatTimeControl(msg.clock),
              });
              continue;
            }

            // Incremental move / state update
            if (typeof msg.fen === 'string') {
              const nextFen = msg.fen as string;
              const nextLastMove = parseUciMove(msg.lm);
              const statusName = msg.status?.name || 'started';
              const isLive =
                statusName === 'started' || statusName === 'created';

              if (
                soundEnabledRef.current &&
                nextFen !== prevFenRef.current
              ) {
                try {
                  const chess = new Chess(nextFen);
                  if (chess.isGameOver()) {
                    playChessSound('end');
                  } else if (chess.inCheck()) {
                    playChessSound('check');
                  } else {
                    playChessSound('move');
                  }
                } catch {
                  playChessSound('move');
                }
              }
              prevFenRef.current = nextFen;

              setState((prev) => ({
                ...prev,
                fen: nextFen,
                lastMove: nextLastMove ?? prev.lastMove,
                wTimeMs:
                  typeof msg.wc === 'number' ? msg.wc * 1000 : prev.wTimeMs,
                bTimeMs:
                  typeof msg.bc === 'number' ? msg.bc * 1000 : prev.bTimeMs,
                turns:
                  typeof msg.turns === 'number' ? msg.turns : prev.turns + 1,
                isLive,
                statusName,
                winner: msg.winner ?? prev.winner,
              }));

              if (!isLive) {
                onGameEnded();
              }
            }
          }
        }

        if (!controller.signal.aborted) {
          onGameEnded();
        }
      } catch {
        if (!controller.signal.aborted) {
          retryTimer = window.setTimeout(() => {
            if (!controller.signal.aborted) {
              connectStream();
            }
          }, 2500);
        }
      }
    };

    connectStream();

    return () => {
      controller.abort();
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [activeGameId, loadLatestFinishedGame, onGameEnded]);

  // Smooth 100ms clock tick for active side
  useEffect(() => {
    if (!state.isLive || state.turns < 2) return;
    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = now - lastTick;
      lastTick = now;
      const turn = extractTurnFromFen(prevFenRef.current);
      setState((prev) => {
        if (!prev.isLive) return prev;
        if (turn === 'w' && prev.wTimeMs !== null) {
          return { ...prev, wTimeMs: Math.max(0, prev.wTimeMs - delta) };
        }
        if (turn === 'b' && prev.bTimeMs !== null) {
          return { ...prev, bTimeMs: Math.max(0, prev.bTimeMs - delta) };
        }
        return prev;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [state.isLive, state.turns]);

  // Default orientation puts the watched bot at the bottom
  const isBotBlack =
    state.black.name.toLowerCase() === bot.id.toLowerCase();
  const baseOrientation: 'w' | 'b' = isBotBlack ? 'b' : 'w';
  const orientation: 'w' | 'b' = manualFlip
    ? baseOrientation === 'w'
      ? 'b'
      : 'w'
    : baseOrientation;

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w';
  const bottomColor: 'w' | 'b' = orientation;
  const topPlayer = topColor === 'w' ? state.white : state.black;
  const bottomPlayer = bottomColor === 'w' ? state.white : state.black;
  const topClock = topColor === 'w' ? state.wTimeMs : state.bTimeMs;
  const bottomClock = bottomColor === 'w' ? state.wTimeMs : state.bTimeMs;

  const activeTurn = extractTurnFromFen(state.fen);
  const topActive = state.isLive && activeTurn === topColor;
  const bottomActive = state.isLive && activeTurn === bottomColor;

  const lichessUrl = state.gameId
    ? `https://lichess.org/${state.gameId}`
    : `https://lichess.org/@/${bot.id}`;

  return (
    <div className="h-full min-h-0 flex flex-col items-center justify-center">
      <div className="w-full max-w-[min(100%,calc(100dvh-13.5rem))] flex flex-col gap-2">
        {/* Compact Bot Badge + Speed Row */}
        <div className="flex items-center justify-between px-1 shrink-0">
          <div className="inline-flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                state.isLive
                  ? 'bg-[#EF4444] animate-pulse'
                  : online
                    ? 'bg-[#10B981]'
                    : 'bg-[#9CA3AF]'
              }`}
            />
            <span className="font-display text-sm font-bold text-[#181A1F]">
              {bot.label}
            </span>
          </div>

          {state.timeLabel && (
            <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-full bg-[#F2F2EF] text-[#4B5563]">
              {state.timeLabel}
            </span>
          )}
        </div>

        {/* Top Player Bar */}
        <div
          className={`flex items-center justify-between px-3.5 py-2 rounded-2xl transition-colors shrink-0 ${
            topActive
              ? 'bg-[#F2F2EF] ring-2 ring-[#3B82F6]/45'
              : 'bg-[#F2F2EF]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                topColor === 'b'
                  ? 'bg-[#181A1F]'
                  : 'bg-[#FAF9F6] ring-1 ring-[#181A1F]/25'
              }`}
            />
            {topPlayer.title && (
              <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#181A1F]/10 text-[#181A1F] shrink-0">
                {topPlayer.title}
              </span>
            )}
            <span className="text-xs sm:text-sm font-semibold text-[#181A1F] truncate">
              {topPlayer.name}
            </span>
            {topPlayer.rating !== undefined && (
              <span className="text-xs font-mono-tabular text-[#6B7280] shrink-0">
                {topPlayer.rating}
              </span>
            )}
          </div>

          <span className="font-mono-tabular text-sm sm:text-base font-bold text-[#181A1F] shrink-0 ml-2">
            {formatClock(topClock)}
          </span>
        </div>

        {/* Chessboard + Side Flip Button */}
        <div className="flex items-center gap-2">
          <div
            className={`flex-1 min-w-0 p-[2px] rounded-[18px] bg-gradient-to-br ${bot.accentGradient} shadow-sm`}
          >
            <div className="rounded-[16px] overflow-hidden bg-[#FAF9F6]">
              <MinimalChessBoard
                fen={state.fen}
                orientation={orientation}
                interactive={false}
                lastMove={state.lastMove}
                onAttemptMove={() => false}
              />
            </div>
          </div>

          {/* Side Icon Controls (No Text) */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setManualFlip((prev) => !prev)}
              aria-label="Flip board"
              className="w-8 h-8 rounded-full bg-[#F2F2EF] hover:bg-[#181A1F] text-[#181A1F] hover:text-[#FAF9F6] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
            <a
              href={lichessUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open on Lichess"
              className="w-8 h-8 rounded-full bg-[#F2F2EF] hover:bg-[#181A1F] text-[#4B5563] hover:text-[#FAF9F6] flex items-center justify-center transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Bottom Player Bar */}
        <div
          className={`flex items-center justify-between px-3.5 py-2 rounded-2xl transition-colors shrink-0 ${
            bottomActive
              ? 'bg-[#181A1F] text-[#FAF9F6] ring-2 ring-[#10B981]/60'
              : 'bg-[#181A1F] text-[#FAF9F6]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                bottomColor === 'w'
                  ? 'bg-[#FAF9F6]'
                  : 'bg-[#181A1F] ring-1 ring-[#FAF9F6]/40'
              }`}
            />
            {bottomPlayer.title && (
              <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-white/15 text-[#FAF9F6] shrink-0">
                {bottomPlayer.title}
              </span>
            )}
            <span className="text-xs sm:text-sm font-semibold truncate">
              {bottomPlayer.name}
            </span>
            {bottomPlayer.rating !== undefined && (
              <span className="text-xs font-mono-tabular text-white/65 shrink-0">
                {bottomPlayer.rating}
              </span>
            )}
          </div>

          <span className="font-mono-tabular text-sm sm:text-base font-bold shrink-0 ml-2">
            {formatClock(bottomClock)}
          </span>
        </div>
      </div>
    </div>
  );
};

export const LichessLiveView: React.FC<LichessLiveViewProps> = ({
  lang,
  onBack,
}) => {
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mobileBot, setMobileBot] = useState<LichessBotId>('SparkchessEngine');
  const [botStatuses, setBotStatuses] = useState<
    Record<LichessBotId, { online: boolean; playingId: string | null }>
  >({
    SparkchessEngine: { online: false, playingId: null },
    'SparkFish-HCE': { online: false, playingId: null },
  });

  const pollStatuses = useCallback(async () => {
    try {
      const res = await fetch(
        'https://lichess.org/api/users/status?ids=sparkchessengine,sparkfish-hce&withGameIds=true'
      );
      if (!res.ok) return;
      const items: UserStatusResponseItem[] = await res.json();
      if (!Array.isArray(items)) return;

      setBotStatuses((prev) => {
        const next = { ...prev };
        for (const item of items) {
          const idLower = (item.id || '').toLowerCase();
          if (idLower === 'sparkchessengine') {
            next.SparkchessEngine = {
              online: Boolean(item.online),
              playingId: item.playingId || null,
            };
          } else if (idLower === 'sparkfish-hce') {
            next['SparkFish-HCE'] = {
              online: Boolean(item.online),
              playingId: item.playingId || null,
            };
          }
        }
        return next;
      });
    } catch {
      // Silent retry on next interval
    }
  }, []);

  useEffect(() => {
    pollStatuses();
    const timer = window.setInterval(pollStatuses, 4000);
    return () => window.clearInterval(timer);
  }, [pollStatuses]);

  return (
    <div className="h-dvh overflow-hidden bg-[#FAF9F6] text-[#181A1F] flex flex-col">
      {/* Minimal Header */}
      <header className="shrink-0 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#181A1F]/8">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] hover:text-[#181A1F] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'en' ? 'Back' : lang === 'fr' ? 'Retour' : '返回'}</span>
          </button>

          {/* Mobile Bot Switcher (<lg) */}
          <div className="flex lg:hidden items-center gap-1.5 bg-[#F2F2EF] p-1 rounded-full">
            {LIVE_BOTS.map((bot) => {
              const active = mobileBot === bot.id;
              const isPlaying = Boolean(botStatuses[bot.id].playingId);
              return (
                <button
                  key={bot.id}
                  type="button"
                  onClick={() => setMobileBot(bot.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#181A1F] text-[#FAF9F6]'
                      : 'text-[#4B5563] hover:text-[#181A1F]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isPlaying ? 'bg-[#EF4444] animate-pulse' : 'bg-[#9CA3AF]'
                    }`}
                  />
                  <span>{bot.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label="Toggle sound"
            className="w-8 h-8 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] flex items-center justify-center text-[#181A1F] transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9CA3AF]" />
            )}
          </button>
        </div>
      </header>

      {/* Dual Live Broadcast Stage */}
      <main className="flex-1 min-h-0 overflow-hidden max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-3 sm:py-4 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-center">
        {LIVE_BOTS.map((bot) => {
          const status = botStatuses[bot.id];
          const hiddenOnMobile = mobileBot !== bot.id ? 'hidden lg:flex' : 'flex';
          return (
            <div key={bot.id} className={`${hiddenOnMobile} h-full min-h-0 flex-col`}>
              <BotLiveStage
                bot={bot}
                activeGameId={status.playingId}
                online={status.online}
                soundEnabled={soundEnabled}
                onGameEnded={pollStatuses}
              />
            </div>
          );
        })}
      </main>
    </div>
  );
};
