import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  ExternalLink,
  Volume2,
  VolumeX,
  Copy,
  Check,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { NnueNeuralBackground } from './NnueNeuralBackground';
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
  sanMoves: string[];
  pgn: string;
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
    sanMoves: [],
    pgn: '',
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
): { from: string; to: string; promotion?: string } | null {
  if (!lm || lm.length < 4) return null;
  return {
    from: lm.slice(0, 2),
    to: lm.slice(2, 4),
    promotion: lm.length > 4 ? lm[4] : undefined,
  };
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

function formatMovetext(sanMoves: string[]): string {
  const parts: string[] = [];
  for (let i = 0; i < sanMoves.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const white = sanMoves[i];
    const black = sanMoves[i + 1];
    parts.push(black ? `${moveNum}. ${white} ${black}` : `${moveNum}. ${white}`);
  }
  return parts.join(' ');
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

export const LichessLiveView: React.FC<LichessLiveViewProps> = ({
  lang,
  onBack,
}) => {
  const [selectedBotId, setSelectedBotId] =
    useState<LichessBotId>('SparkchessEngine');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [manualFlip, setManualFlip] = useState(false);
  const [botStatuses, setBotStatuses] = useState<
    Record<LichessBotId, { online: boolean; playingId: string | null }>
  >({
    SparkchessEngine: { online: false, playingId: null },
    'SparkFish-HCE': { online: false, playingId: null },
  });

  const activeBot =
    LIVE_BOTS.find((b) => b.id === selectedBotId) || LIVE_BOTS[0];
  const activeStatus = botStatuses[activeBot.id];
  const activeGameId = activeStatus.playingId;

  const [state, setState] = useState<LiveGameState>(() =>
    createEmptyGameState(activeBot.label)
  );

  const prevFenRef = useRef<string>(INITIAL_FEN);
  const movesRef = useRef<string[]>([]);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const movesScrollRef = useRef<HTMLDivElement | null>(null);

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
      // Silent retry
    }
  }, []);

  useEffect(() => {
    pollStatuses();
    const timer = window.setInterval(pollStatuses, 4000);
    return () => window.clearInterval(timer);
  }, [pollStatuses]);

  // Reset board view cleanly when switching bot
  useEffect(() => {
    setManualFlip(false);
    setCopiedPgn(false);
    movesRef.current = [];
    prevFenRef.current = INITIAL_FEN;
    setState(createEmptyGameState(activeBot.label));
  }, [activeBot.id, activeBot.label]);

  // Auto-scroll move list to latest move
  useEffect(() => {
    if (movesScrollRef.current) {
      movesScrollRef.current.scrollTop = movesScrollRef.current.scrollHeight;
    }
  }, [state.sanMoves.length]);

  // Load latest finished game when idle
  const loadLatestFinishedGame = useCallback(
    async (botId: LichessBotId, signal: AbortSignal) => {
      try {
        const res = await fetch(
          `https://lichess.org/api/games/user/${encodeURIComponent(
            botId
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
        let sanMoves: string[] = [];
        let pgn = '';

        if (typeof g.pgn === 'string' && g.pgn.trim()) {
          pgn = g.pgn.trim();
          const chess = new Chess();
          try {
            chess.loadPgn(pgn);
            fen = chess.fen();
            const history = chess.history({ verbose: true });
            turns = history.length;
            sanMoves = history.map((h) => h.san);
            const last = history[history.length - 1];
            if (last) {
              lastMove = { from: last.from, to: last.to };
            }
          } catch {
            // keep defaults
          }
        } else if (typeof g.lastFen === 'string') {
          fen = g.lastFen;
        }

        prevFenRef.current = fen;
        movesRef.current = sanMoves;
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
          sanMoves,
          pgn: pgn || formatMovetext(sanMoves),
        });
      } catch {
        // Silent fallback
      }
    },
    []
  );

  // Sync full SAN/PGN history on joining an active game, then stream moves
  useEffect(() => {
    const controller = new AbortController();

    if (!activeGameId) {
      void loadLatestFinishedGame(activeBot.id, controller.signal);
      return () => controller.abort();
    }

    // Seed existing moves/PGN when joining mid-game
    const seedExistingPgn = async () => {
      try {
        const res = await fetch(
          `https://lichess.org/game/export/${encodeURIComponent(
            activeGameId
          )}?evals=false&clocks=false`,
          {
            headers: { Accept: 'application/x-chess-pgn' },
            signal: controller.signal,
          }
        );
        if (!res.ok) return;
        const pgnText = (await res.text()).trim();
        if (!pgnText || controller.signal.aborted) return;
        const chess = new Chess();
        try {
          chess.loadPgn(pgnText);
          const history = chess.history({ verbose: true });
          const sanMoves = history.map((h) => h.san);
          if (sanMoves.length >= movesRef.current.length) {
            movesRef.current = sanMoves;
            setState((prev) => ({
              ...prev,
              sanMoves,
              pgn: pgnText,
            }));
          }
        } catch {
          // ignore parse error
        }
      } catch {
        // ignore seed failure
      }
    };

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

            if (msg.players) {
              const initialFen = msg.fen || INITIAL_FEN;
              prevFenRef.current = initialFen;
              const statusName = msg.status?.name || 'started';
              const isLive =
                statusName === 'started' || statusName === 'created';

              setState((prev) => ({
                ...prev,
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
              }));
              void seedExistingPgn();
              continue;
            }

            if (typeof msg.fen === 'string') {
              const nextFen = msg.fen as string;
              const parsedLm = parseUciMove(msg.lm);
              const statusName = msg.status?.name || 'started';
              const isLive =
                statusName === 'started' || statusName === 'created';

              let nextSanMoves = movesRef.current;
              if (nextFen !== prevFenRef.current && parsedLm) {
                try {
                  const stepChess = new Chess(prevFenRef.current);
                  const mv = stepChess.move({
                    from: parsedLm.from,
                    to: parsedLm.to,
                    promotion: parsedLm.promotion,
                  });
                  if (mv) {
                    nextSanMoves = [...movesRef.current, mv.san];
                    movesRef.current = nextSanMoves;
                  }
                  if (soundEnabledRef.current) {
                    if (stepChess.isGameOver()) playChessSound('end');
                    else if (stepChess.inCheck()) playChessSound('check');
                    else if (mv?.captured) playChessSound('capture');
                    else playChessSound('move');
                  }
                } catch {
                  if (soundEnabledRef.current) playChessSound('move');
                }
              }
              prevFenRef.current = nextFen;

              const movetext = formatMovetext(nextSanMoves);

              setState((prev) => ({
                ...prev,
                fen: nextFen,
                lastMove: parsedLm ?? prev.lastMove,
                wTimeMs:
                  typeof msg.wc === 'number' ? msg.wc * 1000 : prev.wTimeMs,
                bTimeMs:
                  typeof msg.bc === 'number' ? msg.bc * 1000 : prev.bTimeMs,
                turns:
                  typeof msg.turns === 'number' ? msg.turns : prev.turns + 1,
                isLive,
                statusName,
                winner: msg.winner ?? prev.winner,
                sanMoves: nextSanMoves,
                pgn: movetext || prev.pgn,
              }));

              if (!isLive) {
                void pollStatuses();
              }
            }
          }
        }

        if (!controller.signal.aborted) {
          void pollStatuses();
        }
      } catch {
        if (!controller.signal.aborted) {
          retryTimer = window.setTimeout(() => {
            if (!controller.signal.aborted) {
              void connectStream();
            }
          }, 2500);
        }
      }
    };

    void connectStream();

    return () => {
      controller.abort();
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [activeGameId, activeBot.id, loadLatestFinishedGame, pollStatuses]);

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

  const isBotBlack =
    state.black.name.toLowerCase() === activeBot.id.toLowerCase();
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
    : `https://lichess.org/@/${activeBot.id}`;

  const movetextDisplay = state.pgn || formatMovetext(state.sanMoves);

  const handleCopyPgn = async () => {
    if (!movetextDisplay) return;
    try {
      await navigator.clipboard.writeText(movetextDisplay);
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative min-h-dvh lg:h-dvh lg:overflow-hidden bg-transparent text-[#0F172A] flex flex-col">
      <NnueNeuralBackground subtle />
      {/* Minimal Header: Back + Top-Left Bot Switcher + Sound */}
      <header className="relative z-10 shrink-0 bg-[#F4F0E6]/92 backdrop-blur-md border-b border-[#0F172A]/8">
        <div className="max-w-[1280px] mx-auto px-3 sm:px-8 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">
                {lang === 'en' ? 'Back' : lang === 'fr' ? 'Retour' : '返回'}
              </span>
            </button>

            {/* Top-Left Compact Bot Account Switcher */}
            <div className="inline-flex items-center gap-1 bg-[#F4F0E6] p-1 rounded-full shrink-0">
              {LIVE_BOTS.map((bot) => {
                const active = selectedBotId === bot.id;
                const isPlaying = Boolean(botStatuses[bot.id].playingId);
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => setSelectedBotId(bot.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0F172A] text-[#F4F7FB]'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isPlaying
                          ? 'bg-[#EF4444] animate-pulse'
                          : botStatuses[bot.id].online
                          ? 'bg-[#10B981]'
                          : 'bg-[#9CA3AF]'
                      }`}
                    />
                    <span>{bot.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label="Toggle sound"
            className="w-8 h-8 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] flex items-center justify-center text-[#0F172A] transition-colors cursor-pointer shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#9CA3AF]" />
            )}
          </button>
        </div>
      </header>

      {/* Main Split Stage: Left Board | Right Synced Moves & PGN */}
      <main className="relative z-10 flex-1 min-h-0 lg:overflow-hidden max-w-[1280px] w-full mx-auto px-3 sm:px-8 py-3 sm:py-5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start lg:items-center">
        {/* Left: Chessboard + Player Bars */}
        <div className="lg:col-span-7 h-full min-h-0 flex flex-col items-center justify-center">
          <div className="w-full max-w-[min(100%,calc(100dvh-13rem))] flex flex-col gap-2">
            {/* Top Player Bar */}
            <div
              className={`flex items-center justify-between px-3.5 py-2 rounded-2xl transition-colors shrink-0 ${
                topActive
                  ? 'bg-[#F4F0E6] ring-2 ring-[#3B82F6]/45'
                  : 'bg-[#F4F0E6]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    topColor === 'b'
                      ? 'bg-[#0F172A]'
                      : 'bg-[#F4F7FB] ring-1 ring-[#0F172A]/25'
                  }`}
                />
                {topPlayer.title && (
                  <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-[#0F172A]/10 text-[#0F172A] shrink-0">
                    {topPlayer.title}
                  </span>
                )}
                <span className="text-xs sm:text-sm font-semibold text-[#0F172A] truncate">
                  {topPlayer.name}
                </span>
                {topPlayer.rating !== undefined && (
                  <span className="text-xs font-mono-tabular text-[#64748B] shrink-0">
                    {topPlayer.rating}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-2">
                {state.timeLabel && (
                  <span className="font-mono-tabular text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/70 text-[#475569]">
                    {state.timeLabel}
                  </span>
                )}
                <span className="font-mono-tabular text-sm sm:text-base font-bold text-[#0F172A]">
                  {formatClock(topClock)}
                </span>
              </div>
            </div>

            {/* Board + Side Flip Icon Controls (No Text) */}
            <div className="flex items-center gap-2">
              <div
                className={`flex-1 min-w-0 p-[2px] rounded-[18px] bg-gradient-to-br ${activeBot.accentGradient} shadow-sm`}
              >
                <div className="rounded-[16px] overflow-hidden bg-[#F4F7FB]">
                  <MinimalChessBoard
                    fen={state.fen}
                    orientation={orientation}
                    interactive={false}
                    lastMove={state.lastMove}
                    onAttemptMove={() => false}
                  />
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setManualFlip((prev) => !prev)}
                  aria-label="Flip board"
                  className="w-8 h-8 rounded-full bg-[#F4F0E6] hover:bg-[#0F172A] text-[#0F172A] hover:text-[#F4F7FB] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                </button>
                <a
                  href={lichessUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open on Lichess"
                  className="w-8 h-8 rounded-full bg-[#F4F0E6] hover:bg-[#0F172A] text-[#475569] hover:text-[#F4F7FB] flex items-center justify-center transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {/* Bottom Player Bar */}
            <div
              className={`flex items-center justify-between px-3.5 py-2 rounded-2xl transition-colors shrink-0 ${
                bottomActive
                  ? 'bg-[#0F172A] text-[#F4F7FB] ring-2 ring-[#10B981]/60'
                  : 'bg-[#0F172A] text-[#F4F7FB]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    bottomColor === 'w'
                      ? 'bg-[#F4F7FB]'
                      : 'bg-[#0F172A] ring-1 ring-[#F4F7FB]/40'
                  }`}
                />
                {bottomPlayer.title && (
                  <span className="text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded bg-white/15 text-[#F4F7FB] shrink-0">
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

        {/* Right: Synced Moves Table & Live PGN */}
        <div className="lg:col-span-5 h-full min-h-0 flex flex-col gap-3 max-h-[calc(100dvh-7rem)] overflow-hidden">
          {/* Paired Moves List */}
          <div className="flex-1 min-h-0 rounded-3xl bg-[#F4F0E6] p-4 flex flex-col gap-2.5 overflow-hidden">
            <div className="flex items-center justify-between shrink-0">
              <span className="inline-flex items-center gap-2 font-mono-tabular text-xs font-bold text-[#0F172A]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    state.isLive
                      ? 'bg-[#EF4444] animate-pulse'
                      : activeStatus.online
                      ? 'bg-[#10B981]'
                      : 'bg-[#9CA3AF]'
                  }`}
                />
                <span>{state.sanMoves.length}</span>
              </span>
              <a
                href={lichessUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono-tabular text-[11px] text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-1 transition-colors"
              >
                <span>{state.gameId || activeBot.id}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div
              ref={movesScrollRef}
              className="flex-1 min-h-0 overflow-y-auto rounded-2xl bg-[#F4F7FB] p-3 text-xs font-mono-tabular"
            >
              {state.sanMoves.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[#9CA3AF]">
                  —
                </div>
              ) : (
                <div className="grid grid-cols-[2.2rem_1fr_1fr] gap-x-2 gap-y-1">
                  {Array.from({
                    length: Math.ceil(state.sanMoves.length / 2),
                  }).map((_, idx) => (
                    <React.Fragment key={idx}>
                      <span className="text-[#9CA3AF] select-none">
                        {idx + 1}.
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          idx * 2 === state.sanMoves.length - 1
                            ? 'bg-[#0F172A] text-[#F4F7FB] font-semibold'
                            : 'text-[#0F172A]'
                        }`}
                      >
                        {state.sanMoves[idx * 2]}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded ${
                          idx * 2 + 1 === state.sanMoves.length - 1
                            ? 'bg-[#0F172A] text-[#F4F7FB] font-semibold'
                            : 'text-[#0F172A]'
                        }`}
                      >
                        {state.sanMoves[idx * 2 + 1] || ''}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Synced PGN Box */}
          <div className="shrink-0 rounded-3xl bg-[#F4F0E6] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-xs font-bold text-[#0F172A]">
                PGN
              </span>
              <button
                type="button"
                onClick={handleCopyPgn}
                disabled={!movetextDisplay}
                aria-label="Copy PGN"
                className="w-7 h-7 rounded-full bg-[#F4F7FB] hover:bg-[#0F172A] text-[#0F172A] hover:text-[#F4F7FB] disabled:opacity-40 flex items-center justify-center transition-colors cursor-pointer"
              >
                {copiedPgn ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            <textarea
              readOnly
              value={movetextDisplay}
              rows={3}
              className="w-full resize-none rounded-2xl bg-[#F4F7FB] p-3 text-[11px] font-mono-tabular text-[#475569] focus:outline-none"
            />
          </div>
        </div>
      </main>
    </div>
  );
};
