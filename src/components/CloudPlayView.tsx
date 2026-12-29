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
        const moveObj = chess.move({ from, to, promotion });
        if (!moveObj) return;

        if (!selectedTime.unlimited) {
          if (moveObj.color === 'w') setWTimeMs((t) => t + selectedTime.incMs);
          else setBTimeMs((t) => t + selectedTime.incMs);
        }

        const nextUci = [...movesSnapshot, res.bestMove];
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
    <div className="relative min-h-dvh lg:h-dvh lg:overflow-hidden bg-transparent text-[#0F172A] flex flex-col">
      <NnueNeuralBackground subtle />
      <header className="relative z-30 shrink-0 bg-[#F4F0E6]/92 backdrop-blur-md border-b border-[#0F172A]/8">
        <div className="max-w-[1240px] mx-auto px-3.5 sm:px-8 lg:px-12 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            onClick={onBack}
            className="px-3 sm:px-4 py-2 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{tr('Back to Home', '返回首页', "Retour à l'accueil")}</span>
          </button>

          <img
            src={`${import.meta.env.BASE_URL}assets/Logo.png`}
            alt="SparkFish"
            className="w-7 h-7 rounded-md object-cover shadow-xs"
          />

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="p-2.5 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] text-[#0F172A] transition-colors cursor-pointer"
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

      <main className="relative z-10 flex-1 min-h-0 lg:overflow-hidden max-w-[1240px] w-full mx-auto px-3 sm:px-8 lg:px-12 py-3 sm:py-5 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-5 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-10 items-start lg:items-center">
        {/* Left: Chessboard & Clocks — strictly fits one viewport without vertical scroll */}
        <div className="lg:col-span-7 h-full min-h-0 flex flex-col items-center justify-center gap-2.5">
          <div className="w-full max-w-[min(100%,calc(100dvh-13.5rem))] flex flex-col gap-2.5">
            {/* Top Player Bar */}
            <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#F4F0E6] shrink-0">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-3 h-3 rounded-full ${
                    orientation === 'w' ? 'bg-[#0F172A]' : 'bg-[#F4F7FB] ring-1 ring-[#0F172A]/25'
                  }`}
                />
                <span className="text-sm font-semibold">
                  {orientation === playerColor ? 'SparkFish (WASM)' : tr('You', '你', 'Vous')}
                </span>
                {isThinking && orientation === playerColor && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
                )}
              </div>
              <span className="font-mono-tabular text-base sm:text-lg font-bold">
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
            <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#0F172A] text-[#F4F7FB] shrink-0">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-3 h-3 rounded-full ${
                    orientation === 'w' ? 'bg-[#F4F7FB]' : 'bg-[#0F172A] ring-1 ring-[#F4F7FB]/40'
                  }`}
                />
                <span className="text-sm font-semibold">
                  {orientation === playerColor ? tr('You', '你', 'Vous') : 'SparkFish (WASM)'}
                </span>
                {isThinking && orientation !== playerColor && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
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

        {/* Right: Loading Ring (only when uncached), Setup & Move Log */}
        <div className="lg:col-span-5 max-h-full overflow-y-auto space-y-4 pr-0.5">
          {!engineStatus.ready &&
            !engineStatus.cachedInBrowser &&
            !engineStatus.error && (
              <div className="flex items-center justify-center py-4">
                <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#F4F0E6]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0F172A]" />
                  <span className="text-xs font-mono-tabular font-semibold text-[#0F172A]">
                    {engineStatus.downloadProgress}%
                  </span>
                </div>
              </div>
            )}

          {engineStatus.error && (
            <div className="rounded-2xl bg-[#F4F0E6] px-4 py-3 flex items-center gap-2 text-xs text-[#D93829] font-mono-tabular break-all">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{engineStatus.error}</span>
            </div>
          )}

          {/* Match Setup */}
          <div className="rounded-3xl bg-[#F4F0E6] p-5 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-mono-tabular text-[#64748B]">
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
                    className={`py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      sideChoice === opt.id
                        ? 'bg-[#0F172A] text-[#F4F7FB]'
                        : 'bg-[#F4F7FB] text-[#0F172A] hover:bg-[#EAE4D5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono-tabular text-[#64748B]">
                {tr('Time Control', '时限', 'Cadence')}
              </div>
              <div className="flex flex-wrap gap-2">
                {TIME_PRESETS.map((tp) => (
                  <button
                    key={tp.id}
                    type="button"
                    onClick={() => setSelectedTime(tp)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tabular transition-colors cursor-pointer ${
                      selectedTime.id === tp.id
                        ? 'bg-[#0F172A] text-[#F4F7FB]'
                        : 'bg-[#F4F7FB] text-[#0F172A] hover:bg-[#EAE4D5]'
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
                className="w-full flex items-center justify-between px-3.5 py-2 rounded-2xl bg-[#F4F7FB] hover:bg-[#EAE4D5] disabled:opacity-50 text-xs font-medium text-[#0F172A] transition-colors cursor-pointer"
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
                <div className="rounded-2xl bg-[#F4F7FB] p-3 space-y-2.5 max-h-60 overflow-y-auto">
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={handleResetUciDefaults}
                      className="text-[11px] font-mono-tabular text-[#64748B] hover:text-[#0F172A] underline underline-offset-2 cursor-pointer"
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
                        <label className="font-mono-tabular text-[#0F172A] truncate shrink-0 max-w-[52%]" title={opt.name}>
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
                                ? 'bg-[#0F172A] text-[#F4F7FB]'
                                : 'bg-[#F4F0E6] text-[#64748B] hover:text-[#0F172A]'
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
                            className="w-24 px-2.5 py-1 rounded-full bg-[#F4F0E6] text-[11px] font-mono-tabular text-right text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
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
                            className="max-w-[46%] px-2.5 py-1 rounded-full bg-[#F4F0E6] text-[11px] font-mono-tabular text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20 cursor-pointer"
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
                            className="w-28 sm:w-32 px-2.5 py-1 rounded-full bg-[#F4F0E6] text-[11px] font-mono-tabular text-[#0F172A] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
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
              className="w-full py-3 rounded-full bg-[#0F172A] hover:bg-[#272A33] disabled:opacity-40 text-[#F4F7FB] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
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
            <div className="rounded-3xl bg-[#F4F0E6] p-5 space-y-4">
              {gameOverText && (
                <div className="px-4 py-3 rounded-2xl bg-[#0F172A] text-[#F4F7FB] text-sm font-semibold text-center">
                  {gameOverText}
                </div>
              )}

              {drawFeedback && (
                <div className="px-4 py-2.5 rounded-2xl bg-[#F4F7FB] text-xs text-[#D93829] font-medium text-center">
                  {drawFeedback}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="flex-1 py-2 px-3 rounded-full bg-[#F4F7FB] hover:bg-[#EAE4D5] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{tr('Flip', '翻转棋盘', 'Inverser')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOfferDraw}
                  disabled={Boolean(gameOverText) || isThinking || isCheckingDraw}
                  className="flex-1 py-2 px-3 rounded-full bg-[#F4F7FB] hover:bg-[#EAE4D5] disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  <span>{tr('Draw', '提和', 'Nulle')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResign}
                  disabled={Boolean(gameOverText)}
                  className="flex-1 py-2 px-3 rounded-full bg-[#F4F7FB] hover:bg-[#D93829] hover:text-[#F4F7FB] disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{tr('Resign', '认输', 'Abandon')}</span>
                </button>
              </div>

              {/* Move History */}
              <div className="max-h-48 overflow-y-auto rounded-2xl bg-[#F4F7FB] p-3 text-xs font-mono-tabular">
                {sanMoves.length === 0 ? (
                  <div className="text-[#64748B] text-center py-2">
                    {tr('No moves yet', '等待走棋', 'Aucun coup')}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {Array.from({ length: Math.ceil(sanMoves.length / 2) }).map(
                      (_, idx) => (
                        <React.Fragment key={idx}>
                          <div className="text-[#0F172A]">
                            <span className="text-[#64748B] mr-1.5">{idx + 1}.</span>
                            {sanMoves[idx * 2]}
                          </div>
                          <div className="text-[#0F172A]">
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
  );
};
