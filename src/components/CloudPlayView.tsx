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
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { playChessSound } from '../utils/chessSounds';
import { wasmEngine, WasmEngineStatus } from '../utils/wasmEngine';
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
  const [evalInfo, setEvalInfo] = useState<{
    scoreText: string;
    depth: number;
    nps: number;
  } | null>(null);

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

        let scoreText = '0.00';
        if (res.mateIn !== null) {
          scoreText = `M${Math.abs(res.mateIn)}`;
        } else {
          const val = (res.scoreCp / 100).toFixed(2);
          scoreText = res.scoreCp > 0 ? `+${val}` : val;
        }
        setEvalInfo({
          scoreText,
          depth: res.depth,
          nps: res.nps,
        });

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
    [selectedTime, style, checkGameEnd, soundEnabled]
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
    setEvalInfo(null);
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
    <div className="min-h-screen bg-[#FAF9F6] text-[#181A1F] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/85 backdrop-blur-md">
        <div className="max-w-[1240px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-xs font-medium text-[#181A1F] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{tr('Back to Home', '返回首页', "Retour à l'accueil")}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}assets/Logo.png`}
              alt="SparkFish"
              className="w-7 h-7 rounded-md object-cover shadow-xs"
            />
            <span className="font-display font-bold text-lg">
              {tr('Play SparkFish', '与 SparkFish 对弈', 'Jouer contre SparkFish')}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="p-2.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-[#181A1F] transition-colors cursor-pointer"
            aria-label="Toggle sound"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#6B7280]" />
            )}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Chessboard & Clocks */}
        <div className="lg:col-span-7 space-y-4 max-w-[600px] w-full mx-auto">
          {/* Top Player Bar */}
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#F2F2EF]">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-3 h-3 rounded-full ${
                  orientation === 'w' ? 'bg-[#181A1F]' : 'bg-[#FAF9F6] ring-1 ring-[#181A1F]/25'
                }`}
              />
              <span className="text-sm font-semibold">
                {orientation === playerColor ? 'SparkFish (WASM)' : tr('You', '你', 'Vous')}
              </span>
              {isThinking && orientation === playerColor && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
              )}
            </div>
            <span className="font-mono-tabular text-lg font-bold">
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
          <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-[#181A1F] text-[#FAF9F6]">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-3 h-3 rounded-full ${
                  orientation === 'w' ? 'bg-[#FAF9F6]' : 'bg-[#181A1F] ring-1 ring-[#FAF9F6]/40'
                }`}
              />
              <span className="text-sm font-semibold">
                {orientation === playerColor ? tr('You', '你', 'Vous') : 'SparkFish (WASM)'}
              </span>
              {isThinking && orientation !== playerColor && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D93829]" />
              )}
            </div>
            <span className="font-mono-tabular text-lg font-bold">
              {selectedTime.unlimited
                ? '∞'
                : formatClock(orientation === 'w' ? wTimeMs : bTimeMs)}
            </span>
          </div>
        </div>

        {/* Right: Engine Status, Setup & Move Log */}
        <div className="lg:col-span-5 space-y-5">
          {/* WASM + NNUE Status Card */}
          <div className="rounded-3xl bg-[#F2F2EF] p-5 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono-tabular">
              <span className="font-semibold text-[#181A1F]">
                {tr('Browser WASM Engine', '浏览器端 WASM 引擎', 'Moteur WASM local')}
              </span>
              {engineStatus.ready ? (
                <span className="inline-flex items-center gap-1 text-[#059669]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {engineStatus.cachedInBrowser
                    ? tr('Ready (Cached)', '就绪（已缓存）', 'Prêt (en cache)')
                    : tr('Ready', '已就绪', 'Prêt')}
                </span>
              ) : engineStatus.error ? (
                <span className="inline-flex items-center gap-1 text-[#D93829]">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {tr('Load Failed', '加载失败', 'Erreur')}
                </span>
              ) : (
                <span className="text-[#4B5563]">
                  {engineStatus.downloadProgress}%
                </span>
              )}
            </div>

            {!engineStatus.ready && !engineStatus.error && (
              <div className="w-full h-1.5 rounded-full bg-[#FAF9F6] overflow-hidden">
                <div
                  className="h-full bg-[#181A1F] transition-all duration-300"
                  style={{ width: `${engineStatus.downloadProgress}%` }}
                />
              </div>
            )}

            {engineStatus.error && (
              <p className="text-xs text-[#D93829] font-mono-tabular break-all">
                {engineStatus.error}
              </p>
            )}

            {evalInfo && (
              <div className="flex items-center justify-between pt-1 text-xs font-mono-tabular text-[#4B5563]">
                <span>
                  Eval: <strong className="text-[#181A1F]">{evalInfo.scoreText}</strong>
                </span>
                <span>Depth {evalInfo.depth}</span>
                <span>{Math.round(evalInfo.nps / 1000)}k nps</span>
              </div>
            )}
          </div>

          {/* Match Setup */}
          <div className="rounded-3xl bg-[#F2F2EF] p-5 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-mono-tabular text-[#6B7280]">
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
                        ? 'bg-[#181A1F] text-[#FAF9F6]'
                        : 'bg-[#FAF9F6] text-[#181A1F] hover:bg-[#EAEAE5]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono-tabular text-[#6B7280]">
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
                        ? 'bg-[#181A1F] text-[#FAF9F6]'
                        : 'bg-[#FAF9F6] text-[#181A1F] hover:bg-[#EAEAE5]'
                    }`}
                  >
                    {tp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono-tabular text-[#6B7280]">
                {tr('Engine Style', '引擎棋风', 'Style')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(['Normal', 'Aggressive', 'Solid'] as EngineStyle[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStyle(st)}
                    className={`py-2 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      style === st
                        ? 'bg-[#181A1F] text-[#FAF9F6]'
                        : 'bg-[#FAF9F6] text-[#181A1F] hover:bg-[#EAEAE5]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startNewGame}
              disabled={!engineStatus.ready}
              className="w-full py-3 rounded-full bg-[#181A1F] hover:bg-[#272A33] disabled:opacity-40 text-[#FAF9F6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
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
            <div className="rounded-3xl bg-[#F2F2EF] p-5 space-y-4">
              {gameOverText && (
                <div className="px-4 py-3 rounded-2xl bg-[#181A1F] text-[#FAF9F6] text-sm font-semibold text-center">
                  {gameOverText}
                </div>
              )}

              {drawFeedback && (
                <div className="px-4 py-2.5 rounded-2xl bg-[#FAF9F6] text-xs text-[#D93829] font-medium text-center">
                  {drawFeedback}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="flex-1 py-2 px-3 rounded-full bg-[#FAF9F6] hover:bg-[#EAEAE5] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{tr('Flip', '翻转棋盘', 'Inverser')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOfferDraw}
                  disabled={Boolean(gameOverText) || isThinking || isCheckingDraw}
                  className="flex-1 py-2 px-3 rounded-full bg-[#FAF9F6] hover:bg-[#EAEAE5] disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Handshake className="w-3.5 h-3.5" />
                  <span>{tr('Draw', '提和', 'Nulle')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResign}
                  disabled={Boolean(gameOverText)}
                  className="flex-1 py-2 px-3 rounded-full bg-[#FAF9F6] hover:bg-[#D93829] hover:text-[#FAF9F6] disabled:opacity-40 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{tr('Resign', '认输', 'Abandon')}</span>
                </button>
              </div>

              {/* Move History */}
              <div className="max-h-48 overflow-y-auto rounded-2xl bg-[#FAF9F6] p-3 text-xs font-mono-tabular">
                {sanMoves.length === 0 ? (
                  <div className="text-[#6B7280] text-center py-2">
                    {tr('No moves yet', '等待走棋', 'Aucun coup')}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                    {Array.from({ length: Math.ceil(sanMoves.length / 2) }).map(
                      (_, idx) => (
                        <React.Fragment key={idx}>
                          <div className="text-[#181A1F]">
                            <span className="text-[#6B7280] mr-1.5">{idx + 1}.</span>
                            {sanMoves[idx * 2]}
                          </div>
                          <div className="text-[#181A1F]">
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
