import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  RotateCcw,
  Flag,
  Handshake,
  Volume2,
  VolumeX,
  ArrowUpDown,
  Play,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { NnueNeuralBackground } from './NnueNeuralBackground';
import { BookSticker } from './BookStickers';
import { playChessSound } from '../utils/chessSounds';
import {
  wasmEngine,
  WasmEngineStatus,
  UciOptionDef,
} from '../utils/wasmEngine';
import { AppLang } from './OverviewSection';

interface CloudPlayViewProps {
  lang: AppLang;
  onBack: () => void;
}

type EngineStyle = 'Normal' | 'Aggressive' | 'Solid';
type SideChoice = 'w' | 'b' | 'random';

interface TimePreset {
  id: string;
  label: string;
  baseMs: number;
  incMs: number;
  unlimited?: boolean;
}

const TIME_PRESETS: TimePreset[] = [
  { id: '1+0', label: '1+0', baseMs: 60_000, incMs: 0 },
  { id: '3+2', label: '3+2', baseMs: 180_000, incMs: 2_000 },
  { id: '5+3', label: '5+3', baseMs: 300_000, incMs: 3_000 },
  { id: '10+0', label: '10+0', baseMs: 600_000, incMs: 0 },
  { id: 'unlimited', label: '∞', baseMs: 0, incMs: 0, unlimited: true },
];

function formatClock(ms: number): string {
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CloudPlayView: React.FC<CloudPlayViewProps> = ({ lang, onBack }) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [engineStatus, setEngineStatus] = useState<WasmEngineStatus>({
    ready: wasmEngine.isReady(),
    downloading: !wasmEngine.isReady(),
    downloadProgress: wasmEngine.isReady() ? 100 : 0,
    cachedInBrowser: false,
    error: null,
  });

  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [selectedTime, setSelectedTime] = useState<TimePreset>(TIME_PRESETS[1]);
  const [style, setStyle] = useState<EngineStyle>('Normal');
  const [uciOptions, setUciOptions] = useState<UciOptionDef[]>([]);
  const [uciValues, setUciValues] = useState<
    Record<string, string | number | boolean>
  >({});
  const [showUciOptions, setShowUciOptions] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [fen, setFen] = useState<string>(new Chess().fen());
  const [uciMoves, setUciMoves] = useState<string[]>([]);
  const [sanMoves, setSanMoves] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
    null
  );

  const [gameStarted, setGameStarted] = useState<boolean>(false);
  const [gameOverText, setGameOverText] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState<boolean>(false);
  const [isCheckingDraw, setIsCheckingDraw] = useState<boolean>(false);
  const [drawFeedback, setDrawFeedback] = useState<string | null>(null);
  const [lastEngineInfo, setLastEngineInfo] = useState<{
    depth: number;
    nps: number;
    evalText: string;
  } | null>(null);

  const [wTimeMs, setWTimeMs] = useState<number>(TIME_PRESETS[1].baseMs);
  const [bTimeMs, setBTimeMs] = useState<number>(TIME_PRESETS[1].baseMs);

  const abortRef = useRef<AbortController | null>(null);
  const chessRef = useRef<Chess>(new Chess());

  useEffect(() => {
    const unsub = wasmEngine.subscribe(setEngineStatus);
    const controller = new AbortController();
    wasmEngine.init(controller.signal).catch(() => {});

    const onUnload = () => wasmEngine.terminate();
    window.addEventListener('pagehide', onUnload);

    return () => {
      controller.abort();
      unsub();
      window.removeEventListener('pagehide', onUnload);
      wasmEngine.terminate();
    };
  }, []);

  useEffect(() => {
    if (!engineStatus.ready || uciOptions.length > 0) return;
    let cancelled = false;
    wasmEngine
      .getUciOptions()
      .then((opts) => {
        if (cancelled || !Array.isArray(opts) || opts.length === 0) return;
        setUciOptions(opts);
        const defaults: Record<string, string | number | boolean> = {};
        for (const opt of opts) {
          if (opt.type !== 'button') {
            defaults[opt.name] = opt.defaultValue;
          }
        }
        setUciValues(defaults);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [engineStatus.ready, uciOptions.length]);

  const handleResetUciDefaults = () => {
    const defaults: Record<string, string | number | boolean> = {};
    for (const opt of uciOptions) {
      if (opt.type !== 'button') {
        defaults[opt.name] = opt.defaultValue;
      }
    }
    setUciValues(defaults);
    if (defaults.Style === 'Normal' || defaults.Style === 'Aggressive' || defaults.Style === 'Solid') {
      setStyle(defaults.Style);
    }
  };

  const checkGameEnd = useCallback(
    (chess: Chess): string | null => {
      if (chess.isCheckmate()) {
        const winner =
          chess.turn() === 'w'
            ? tr('Black wins by checkmate', '黑方将杀获胜', 'Les Noirs gagnent par mat')
            : tr('White wins by checkmate', '白方将杀获胜', 'Les Blancs gagnent par mat');
        return winner;
      }
      if (chess.isStalemate()) {
        return tr('Draw by stalemate', '逼和（和棋）', 'Nulle par pat');
      }
      if (chess.isThreefoldRepetition()) {
        return tr('Draw by threefold repetition', '三次重复局面和棋', 'Nulle par répétition');
      }
      if (chess.isInsufficientMaterial()) {
        return tr('Draw by insufficient material', '子力不足和棋', 'Nulle par matériel insuffisant');
      }
      if (chess.isDraw()) {
        return tr('Draw (50-move rule)', '和棋（50回合规则）', 'Nulle (règle des 50 coups)');
      }
      return null;
    },
    [lang]
  );

  useEffect(() => {
    if (!gameStarted || gameOverText || selectedTime.unlimited) return;
    const interval = setInterval(() => {
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWTimeMs((prev) => {
          if (prev <= 100) {
            setGameOverText(
              tr('Black wins on time', '白方超时，黑方获胜', 'Les Noirs gagnent au temps')
            );
            if (soundEnabled) playChessSound('end');
            return 0;
          }
          return prev - 100;
        });
      } else {
        setBTimeMs((prev) => {
          if (prev <= 100) {
            setGameOverText(
              tr('White wins on time', '黑方超时，白方获胜', 'Les Blancs gagnent au temps')
            );
            if (soundEnabled) playChessSound('end');
            return 0;
          }
          return prev - 100;
        });
      }
    }, 100);
    return () => clearInterval(interval);
  }, [gameStarted, gameOverText, selectedTime.unlimited, soundEnabled, lang]);

  const triggerEngineMove = useCallback(
    async (
      movesSnapshot: string[],
      wRem: number,
      bRem: number,
      isNewGame: boolean
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsThinking(true);

      try {
        const res = await wasmEngine.play(
          {
            fen: chessRef.current.fen(),
            moves: movesSnapshot,
            wtime: wRem,
            btime: bRem,
            winc: selectedTime.incMs,
            binc: selectedTime.incMs,
            unlimited: selectedTime.unlimited,
            style,
            uciOptions: uciOptions.length > 0 ? uciValues : undefined,
            newGame: isNewGame,
          },
          controller.signal
        );

        if (controller.signal.aborted || !res.bestMove) return;

        const from = res.bestMove.slice(0, 2);
        const to = res.bestMove.slice(2, 4);
        const promotion = res.bestMove.length > 4 ? res.bestMove[4] : undefined;

        const chess = chessRef.current;
        let moveObj;
        try {
          moveObj = chess.move({ from, to, promotion });
        } catch {
          setDrawFeedback(
            `Invalid engine move "${res.bestMove}" (turn ${chess.turn()}, engine FEN: ${
              res.debugEngineFen || 'unknown'
            }${res.debugUsedFenFallback ? ', fallback' : ''})`
          );
          return;
        }
        if (!moveObj) return;

        if (!selectedTime.unlimited) {
          if (moveObj.color === 'w') setWTimeMs((t) => t + selectedTime.incMs);
          else setBTimeMs((t) => t + selectedTime.incMs);
        }

        const nextUci = [...movesSnapshot, res.bestMove];
        const moverSign = moveObj.color === 'w' ? 1 : -1;
        const evalText =
          res.mateIn !== null
            ? `${res.mateIn * moverSign > 0 ? '+M' : '-M'}${Math.abs(res.mateIn)}`
            : `${res.scoreCp * moverSign > 0 ? '+' : ''}${((res.scoreCp * moverSign) / 100).toFixed(2)}`;
        setLastEngineInfo({
          depth: res.depth,
          nps: res.nps,
          evalText,
        });
        setFen(chess.fen());
        setUciMoves(nextUci);
        setSanMoves((prev) => [...prev, moveObj.san]);
        setLastMove({ from, to });

        const endText = checkGameEnd(chess);
        if (endText) {
          setGameOverText(endText);
          if (soundEnabled) playChessSound('end');
        } else if (soundEnabled) {
          if (chess.inCheck()) playChessSound('check');
          else if (moveObj.captured) playChessSound('capture');
          else if (moveObj.san.startsWith('O-O')) playChessSound('castle');
          else playChessSound('move');
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setDrawFeedback(
            err instanceof Error ? err.message : 'Engine search error'
          );
        }
      } finally {
        setIsThinking(false);
      }
    },
    [selectedTime, style, uciOptions.length, uciValues, checkGameEnd, soundEnabled]
  );

  const startNewGame = () => {
    abortRef.current?.abort();
    const resolvedSide: 'w' | 'b' =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;

    const fresh = new Chess();
    chessRef.current = fresh;
    setPlayerColor(resolvedSide);
    setOrientation(resolvedSide);
    setFen(fresh.fen());
    setUciMoves([]);
    setSanMoves([]);
    setLastMove(null);
    setGameOverText(null);
    setDrawFeedback(null);
    setLastEngineInfo(null);
    setWTimeMs(selectedTime.baseMs);
    setBTimeMs(selectedTime.baseMs);
    setGameStarted(true);

    if (resolvedSide === 'b') {
      void triggerEngineMove([], selectedTime.baseMs, selectedTime.baseMs, true);
    }
  };

  const handlePlayerMove = (
    from: string,
    to: string,
    promotion?: string
  ): boolean => {
    if (!gameStarted || gameOverText || isThinking) return false;
    const chess = chessRef.current;
    if (chess.turn() !== playerColor) return false;

    try {
      const moveObj = chess.move({ from, to, promotion });
      if (!moveObj) return false;

      let nextW = wTimeMs;
      let nextB = bTimeMs;
      if (!selectedTime.unlimited) {
        if (playerColor === 'w') {
          nextW += selectedTime.incMs;
          setWTimeMs(nextW);
        } else {
          nextB += selectedTime.incMs;
          setBTimeMs(nextB);
        }
      }

      const uci = `${from}${to}${promotion || ''}`;
      const nextUci = [...uciMoves, uci];
      setFen(chess.fen());
      setUciMoves(nextUci);
      setSanMoves((prev) => [...prev, moveObj.san]);
      setLastMove({ from, to });
      setDrawFeedback(null);

      const endText = checkGameEnd(chess);
      if (endText) {
        setGameOverText(endText);
        if (soundEnabled) playChessSound('end');
        return true;
      }

      if (soundEnabled) {
        if (chess.inCheck()) playChessSound('check');
        else if (moveObj.captured) playChessSound('capture');
        else if (moveObj.san.startsWith('O-O')) playChessSound('castle');
        else playChessSound('move');
      }

      void triggerEngineMove(nextUci, nextW, nextB, uciMoves.length === 0);
      return true;
    } catch {
      return false;
    }
  };

  const handleOfferDraw = async () => {
    if (!gameStarted || gameOverText || isThinking || isCheckingDraw) return;
    setIsCheckingDraw(true);
    setDrawFeedback(null);
    try {
      const res = await wasmEngine.checkDraw({
        moves: uciMoves,
        plyCount: uciMoves.length,
        style,
        uciOptions: uciOptions.length > 0 ? uciValues : undefined,
      });
      if (res.accepted) {
        setGameOverText(
          tr('Draw agreed by SparkFish', 'SparkFish 接受和棋', 'Nulle acceptée par SparkFish')
        );
        if (soundEnabled) playChessSound('end');
      } else if (res.reason === 'opening_rule') {
        setDrawFeedback(
          tr(
            'Draw declined (at least 15 moves required)',
            '开局阶段暂不接受和棋（至少需 15 回合）',
            'Nulle refusée (minimum 15 coups requis)'
          )
        );
      } else {
        setDrawFeedback(
          tr('SparkFish declined the draw offer', 'SparkFish 拒绝了和棋提议', 'SparkFish a refusé la nulle')
        );
      }
    } catch {
      setDrawFeedback(tr('Draw check failed', '和棋评估失败', 'Échec de vérification'));
    } finally {
      setIsCheckingDraw(false);
    }
  };

  const handleResign = () => {
    if (!gameStarted || gameOverText) return;
    abortRef.current?.abort();
    setIsThinking(false);
    setGameOverText(
      playerColor === 'w'
        ? tr('White resigned · SparkFish wins', '白方认输 · SparkFish 获胜', 'Les Blancs abandonnent · SparkFish gagne')
        : tr('Black resigned · SparkFish wins', '黑方认输 · SparkFish 获胜', 'Les Noirs abandonnent · SparkFish gagne')
    );
    if (soundEnabled) playChessSound('end');
  };

  return (
    <div className="relative min-h-dvh lg:h-dvh lg:overflow-hidden bg-transparent text-[#161616] flex flex-col p-2 sm:p-4 lg:p-5">
      <NnueNeuralBackground subtle />

      {/* Outer open field-journal shell */}
      <div className="relative z-10 flex-1 min-h-0 max-w-[1460px] w-full mx-auto flex flex-col sf-book-shell">
        {/* Decorative die-cut stickers on desktop corners */}
        <BookSticker
          kind="crossed-knights"
          className="hidden xl:block w-20 h-20 absolute -top-6 -left-6 -rotate-12 z-30"
        />
        <BookSticker
          kind="coffee-book"
          className="hidden xl:block w-16 h-16 absolute -bottom-5 -right-5 rotate-12 z-30"
        />

        <div className="flex-1 min-h-0 flex flex-col sf-book-page rounded-[15px] sm:rounded-[20px] overflow-hidden border border-[#161616]/15">
          {/* Journal Top Bar */}
          <header className="relative z-20 shrink-0 bg-[#EFE9DA] border-b border-[#161616]/12">
            <div className="px-3.5 sm:px-6 h-12 sm:h-14 flex items-center justify-between gap-2 sm:gap-4">
              <button
                type="button"
                onClick={onBack}
                className="px-3 sm:px-4 py-1.5 rounded-full bg-[#F4F0E6] hover:bg-[#161616] border border-[#161616]/18 text-xs font-medium text-[#161616] hover:text-[#F4F0E6] inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr('Back to Home', '返回首页', "Retour à l'accueil")}</span>
              </button>

              <div className="inline-flex items-center gap-2.5 min-w-0">
                <img
                  src={`${import.meta.env.BASE_URL}assets/Logo.png`}
                  alt="SparkFish"
                  className="w-6 h-6 rounded-md object-cover border border-[#161616]/15"
                />
                <span className="font-mono-tabular text-[11px] sm:text-xs font-bold tracking-wider uppercase text-[#161616]/80 truncate">
                  {tr('Play · SparkFish', '对弈 · SparkFish', 'Partie · SparkFish')}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((s) => !s)}
                className="p-2 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/18 text-[#161616] transition-colors cursor-pointer"
                aria-label="Toggle sound"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#64748B]" />
                )}
              </button>
            </div>
          </header>

          <main className="relative flex-1 min-h-0 lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-start lg:items-stretch">
            {/* Subtle center book gutter on desktop */}
            <div className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-[58.333%] w-px bg-gradient-to-b from-transparent via-[#161616]/18 to-transparent z-10" />
            <div className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-[58.333%] -translate-x-1/2 w-8 bg-gradient-to-r from-transparent via-[#161616]/[0.045] to-transparent z-10" />

            {/* Left Page: Enlarged Chessboard & Clocks */}
            <div className="lg:col-span-7 h-full min-h-0 flex flex-col items-center justify-center px-3 sm:px-6 lg:px-8 py-3 sm:py-4">
              <div className="w-full max-w-[min(100%,calc(100dvh-11.5rem))] flex flex-col gap-2">
                {/* Top Player Bar */}
                <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-[#EAE4D5] border border-[#161616]/15 shrink-0">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        orientation === 'w' ? 'bg-[#161616]' : 'bg-[#FAF8F2] ring-1 ring-[#161616]/35'
                      }`}
                    />
                    <span className="text-sm font-semibold text-[#161616]">
                      {orientation === playerColor ? 'SparkFish (WASM)' : tr('You', '你', 'Vous')}
                    </span>
                    {isThinking && orientation === playerColor && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
                    )}
                  </div>
                  <span className="font-mono-tabular text-base sm:text-lg font-bold text-[#161616]">
                    {selectedTime.unlimited
                      ? '∞'
                      : formatClock(orientation === 'w' ? bTimeMs : wTimeMs)}
                  </span>
                </div>

                <MinimalChessBoard
                  fen={fen}
                  orientation={orientation}
                  interactive={
                    gameStarted &&
                    !gameOverText &&
                    !isThinking &&
                    engineStatus.ready &&
                    chessRef.current.turn() === playerColor
                  }
                  lastMove={lastMove}
                  onAttemptMove={handlePlayerMove}
                />

                {/* Bottom Player Bar */}
                <div className="flex items-center justify-between px-4 py-2 rounded-xl bg-[#161616] text-[#F4F0E6] border border-[#161616] shrink-0">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        orientation === 'w' ? 'bg-[#F4F0E6]' : 'bg-[#161616] ring-1 ring-[#F4F0E6]/45'
                      }`}
                    />
                    <span className="text-sm font-semibold">
                      {orientation === playerColor ? tr('You', '你', 'Vous') : 'SparkFish (WASM)'}
                    </span>
                    {isThinking && orientation !== playerColor && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FFD43B]" />
                    )}
                  </div>
                  <span className="font-mono-tabular text-base sm:text-lg font-bold">
                    {selectedTime.unlimited
                      ? '∞'
                      : formatClock(orientation === 'w' ? wTimeMs : bTimeMs)}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Page: Setup, UCI Options & Move Log */}
            <div className="lg:col-span-5 max-h-full overflow-y-auto px-3 sm:px-6 lg:px-7 py-3 sm:py-5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-5 space-y-4">
              {!engineStatus.ready &&
                !engineStatus.cachedInBrowser &&
                !engineStatus.error && (
                  <div className="flex items-center justify-center py-3">
                    <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#EAE4D5] border border-[#161616]/15">
                      <Loader2 className="w-4 h-4 animate-spin text-[#161616]" />
                      <span className="text-xs font-mono-tabular font-semibold text-[#161616]">
                        {engineStatus.downloadProgress}%
                      </span>
                    </div>
                  </div>
                )}

              {engineStatus.error && (
                <div className="rounded-xl bg-[#EAE4D5] border border-[#D93829]/30 px-4 py-3 flex items-center gap-2 text-xs text-[#D93829] font-mono-tabular break-all">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{engineStatus.error}</span>
                </div>
              )}

              {/* Match Setup */}
              <div className="rounded-2xl bg-[#FAF8F2] border border-[#161616]/14 p-4 sm:p-5 space-y-4 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.18)]">
                <div className="space-y-2">
                  <div className="text-[11px] font-mono-tabular font-semibold uppercase tracking-wider text-[#64748B]">
                    {tr('Side', '执棋方', 'Camp')}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'w', label: tr('White', '白方', 'Blancs') },
                        { id: 'random', label: tr('Random', '随机', 'Aléatoire') },
                        { id: 'b', label: tr('Black', '黑方', 'Noirs') },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSideChoice(opt.id)}
                        className={`py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          sideChoice === opt.id
                            ? 'bg-[#161616] text-[#F4F0E6] border-[#161616]'
                            : 'bg-[#F4F0E6] text-[#161616] border-[#161616]/15 hover:bg-[#EAE4D5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-mono-tabular font-semibold uppercase tracking-wider text-[#64748B]">
                    {tr('Time Control', '时限', 'Cadence')}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TIME_PRESETS.map((tp) => (
                      <button
                        key={tp.id}
                        type="button"
                        onClick={() => setSelectedTime(tp)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tabular font-semibold border transition-colors cursor-pointer ${
                          selectedTime.id === tp.id
                            ? 'bg-[#161616] text-[#F4F0E6] border-[#161616]'
                            : 'bg-[#F4F0E6] text-[#161616] border-[#161616]/15 hover:bg-[#EAE4D5]'
                        }`}
                      >
                        {tp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dynamic UCI Options */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowUciOptions((prev) => !prev)}
                    disabled={uciOptions.length === 0}
                    className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/14 disabled:opacity-50 text-xs font-medium text-[#161616] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 font-mono-tabular">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>
                        {tr('UCI Options', 'UCI 选项', 'Options UCI')}
                        {uciOptions.length > 0 ? ` (${uciOptions.length})` : ''}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        showUciOptions ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showUciOptions && uciOptions.length > 0 && (
                    <div className="rounded-xl bg-[#F4F0E6] border border-[#161616]/12 p-3 space-y-2.5 max-h-60 overflow-y-auto">
                      <div className="flex items-center justify-end">
                        <button
                          type="button"
                          onClick={handleResetUciDefaults}
                          className="text-[11px] font-mono-tabular text-[#64748B] hover:text-[#161616] underline underline-offset-2 cursor-pointer"
                        >
                          {tr('Reset defaults', '恢复默认', 'Réinitialiser')}
                        </button>
                      </div>

                      {uciOptions.map((opt) => {
                        const currentVal = uciValues[opt.name] ?? opt.defaultValue;
                        return (
                          <div
                            key={opt.name}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <label
                              className="font-mono-tabular text-[#161616] truncate shrink-0 max-w-[52%]"
                              title={opt.name}
                            >
                              {opt.name}
                            </label>

                            {opt.type === 'check' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setUciValues((prev) => ({
                                    ...prev,
                                    [opt.name]: !Boolean(prev[opt.name] ?? opt.defaultValue),
                                  }))
                                }
                                className={`px-3 py-1 rounded-full text-[11px] font-mono-tabular font-semibold transition-colors cursor-pointer ${
                                  currentVal
                                    ? 'bg-[#161616] text-[#F4F0E6]'
                                    : 'bg-[#EAE4D5] text-[#64748B] hover:text-[#161616]'
                                }`}
                              >
                                {currentVal ? 'ON' : 'OFF'}
                              </button>
                            )}

                            {opt.type === 'spin' && (
                              <input
                                type="number"
                                min={opt.min}
                                max={opt.max}
                                value={Number(currentVal)}
                                onChange={(e) => {
                                  const parsed = parseInt(e.target.value, 10);
                                  if (!Number.isFinite(parsed)) return;
                                  const clamped = Math.max(
                                    opt.min ?? -Infinity,
                                    Math.min(opt.max ?? Infinity, parsed)
                                  );
                                  setUciValues((prev) => ({
                                    ...prev,
                                    [opt.name]: clamped,
                                  }));
                                }}
                                className="w-24 px-2.5 py-1 rounded-full bg-[#FAF8F2] border border-[#161616]/15 text-[11px] font-mono-tabular text-right text-[#161616] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                              />
                            )}

                            {opt.type === 'combo' && (
                              <select
                                value={String(currentVal)}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setUciValues((prev) => ({
                                    ...prev,
                                    [opt.name]: next,
                                  }));
                                  if (
                                    opt.name === 'Style' &&
                                    (next === 'Normal' ||
                                      next === 'Aggressive' ||
                                      next === 'Solid')
                                  ) {
                                    setStyle(next);
                                  }
                                }}
                                className="max-w-[46%] px-2.5 py-1 rounded-full bg-[#FAF8F2] border border-[#161616]/15 text-[11px] font-mono-tabular text-[#161616] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25 cursor-pointer"
                              >
                                {(opt.vars || []).map((v) => (
                                  <option key={v} value={v}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            )}

                            {opt.type === 'string' && (
                              <input
                                type="text"
                                value={String(currentVal)}
                                onChange={(e) =>
                                  setUciValues((prev) => ({
                                    ...prev,
                                    [opt.name]: e.target.value,
                                  }))
                                }
                                placeholder="<empty>"
                                className="w-28 sm:w-32 px-2.5 py-1 rounded-full bg-[#FAF8F2] border border-[#161616]/15 text-[11px] font-mono-tabular text-[#161616] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/25"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={startNewGame}
                  disabled={!engineStatus.ready}
                  className="w-full py-3 rounded-full bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-40 text-[#F4F0E6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  {gameStarted ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>
                    {gameStarted
                      ? tr('New Game', '重新开始', 'Nouvelle partie')
                      : tr('Start Game', '开始对弈', 'Commencer la partie')}
                  </span>
                </button>
              </div>

              {/* Game Controls & Result */}
              {gameStarted && (
                <div className="rounded-2xl bg-[#FAF8F2] border border-[#161616]/14 p-4 sm:p-5 space-y-4 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.18)]">
                  {gameOverText && (
                    <div className="px-4 py-3 rounded-xl bg-[#161616] text-[#F4F0E6] text-sm font-semibold text-center">
                      {gameOverText}
                    </div>
                  )}

                  {drawFeedback && (
                    <div className="px-4 py-2.5 rounded-xl bg-[#F4F0E6] border border-[#D93829]/25 text-xs text-[#D93829] font-medium text-center">
                      {drawFeedback}
                    </div>
                  )}

                  {lastEngineInfo && (
                    <div className="px-3.5 py-1.5 rounded-xl bg-[#F4F0E6] border border-[#161616]/12 text-[11px] font-mono-tabular text-[#475569] flex items-center justify-between gap-2">
                      <span>D{lastEngineInfo.depth} · {lastEngineInfo.nps.toLocaleString()} nps</span>
                      <span className="font-semibold text-[#161616]">Eval {lastEngineInfo.evalText}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      className="flex-1 py-2 px-3 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/14 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span>{tr('Flip', '翻转棋盘', 'Inverser')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOfferDraw}
                      disabled={Boolean(gameOverText) || isThinking || isCheckingDraw}
                      className="flex-1 py-2 px-3 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/14 disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Handshake className="w-3.5 h-3.5" />
                      <span>{tr('Draw', '提和', 'Nulle')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResign}
                      disabled={Boolean(gameOverText)}
                      className="flex-1 py-2 px-3 rounded-full bg-[#F4F0E6] hover:bg-[#D93829] border border-[#161616]/14 hover:border-[#D93829] hover:text-[#F4F0E6] disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{tr('Resign', '认输', 'Abandon')}</span>
                    </button>
                  </div>

                  {/* Move History */}
                  <div className="max-h-52 overflow-y-auto rounded-xl bg-[#F4F0E6] border border-[#161616]/12 p-3 text-xs font-mono-tabular">
                    {sanMoves.length === 0 ? (
                      <div className="text-[#64748B] text-center py-2">
                        {tr('No moves yet', '等待走棋', 'Aucun coup')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                        {Array.from({ length: Math.ceil(sanMoves.length / 2) }).map(
                          (_, idx) => (
                            <React.Fragment key={idx}>
                              <div className="text-[#161616]">
                                <span className="text-[#64748B] mr-1.5">{idx + 1}.</span>
                                {sanMoves[idx * 2]}
                              </div>
                              <div className="text-[#161616]">
                                {sanMoves[idx * 2 + 1] || ''}
                              </div>
                            </React.Fragment>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
