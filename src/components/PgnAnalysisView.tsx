import React, { useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  SlidersHorizontal,
  Play,
  Square,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { wasmEngine, WasmEngineStatus } from '../utils/wasmEngine';
import { AppLang } from './OverviewSection';

interface PgnAnalysisViewProps {
  lang: AppLang;
  onBack: () => void;
}

interface AnalyzedMove {
  plyIndex: number; // 0-based
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  beforeFen: string;
  afterFen: string;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  evalText: string;
  evalWhiteCp: number;
  cpLoss: number;
  isExactMatch: boolean;
  isBlunder: boolean;
  pvSan: string[];
}

const SAMPLE_PGN = `[Event "Casual Game"]
[White "Player"]
[Black "Opponent"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 12. Nbd2 Bd7 13. Nf1 Rfe8 14. Ne3 g6 15. dxe5 dxe5 16. Nh2 Rad8 17. Qf3 Nh5 18. Nd5 Qb7 19. Ng4 Bxg4 20. hxg4`;

const DEPTH_PRESETS = [6, 8, 10, 12, 14];

function toWhiteCp(
  scoreCp: number,
  mateIn: number | null,
  sideToMove: 'w' | 'b'
): number {
  const sign = sideToMove === 'w' ? 1 : -1;
  if (mateIn !== null) {
    const absMate = Math.max(1, Math.abs(mateIn));
    const mateVal = (mateIn > 0 ? 1 : -1) * (10000 - absMate * 10);
    return mateVal * sign;
  }
  return scoreCp * sign;
}

function formatWhiteEval(
  scoreCp: number,
  mateIn: number | null,
  sideToMove: 'w' | 'b'
): string {
  const sign = sideToMove === 'w' ? 1 : -1;
  if (mateIn !== null) {
    const whiteMate = mateIn * sign;
    return whiteMate > 0 ? `+M${Math.abs(whiteMate)}` : `-M${Math.abs(whiteMate)}`;
  }
  const whiteCp = scoreCp * sign;
  const val = (whiteCp / 100).toFixed(2);
  return whiteCp > 0 ? `+${val}` : val;
}

function winPercentFromCp(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

function computeAccuracy(winLosses: number[]): number {
  if (winLosses.length === 0) return 100;
  const avgLoss = winLosses.reduce((a, b) => a + b, 0) / winLosses.length;
  const acc = 103.1668 * Math.exp(-0.04354 * avgLoss) - 3.1669;
  return Math.max(0, Math.min(100, Math.round(acc * 10) / 10));
}

function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci || uci.length < 4) return null;
  try {
    const c = new Chess(fen);
    const m = c.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    return m ? m.san : uci;
  } catch {
    return uci;
  }
}

function pvToSanList(fen: string, pv: string[]): string[] {
  const out: string[] = [];
  try {
    const c = new Chess(fen);
    for (const uci of pv.slice(0, 6)) {
      const m = c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!m) break;
      out.push(m.san);
    }
  } catch {
    // ignore
  }
  return out;
}

export const PgnAnalysisView: React.FC<PgnAnalysisViewProps> = ({
  lang,
  onBack,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [engineStatus, setEngineStatus] = useState<WasmEngineStatus>({
    ready: wasmEngine.isReady(),
    downloading: !wasmEngine.isReady(),
    downloadProgress: wasmEngine.isReady() ? 100 : 0,
    cachedInBrowser: false,
    error: null,
  });

  const [pgnText, setPgnText] = useState<string>('');
  const [showOptions, setShowOptions] = useState<boolean>(false);
  const [depth, setDepth] = useState<number>(10);
  const [depthInput, setDepthInput] = useState<string>('10');

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);

  const [startFen, setStartFen] = useState<string>(new Chess().fen());
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [selectedPly, setSelectedPly] = useState<number>(-1); // -1 = start position
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [accuracy, setAccuracy] = useState<{
    white: number;
    black: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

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
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) {
        return;
      }
      if (analyzedMoves.length === 0) return;
      if (e.key === 'ArrowLeft') {
        setSelectedPly((p) => Math.max(-1, p - 1));
      } else if (e.key === 'ArrowRight') {
        setSelectedPly((p) => Math.min(analyzedMoves.length - 1, p + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [analyzedMoves.length]);

  const handleDepthChange = (raw: string) => {
    setDepthInput(raw);
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 20) {
      setDepth(parsed);
    }
  };

  const handleStopAnalysis = () => {
    abortRef.current?.abort();
    setIsAnalyzing(false);
    setProgressText('');
  };

  const handleStartAnalysis = async () => {
    const trimmed = pgnText.trim();
    if (!trimmed) {
      setParseError(
        tr(
          'Please paste a PGN game first.',
          '请先输入或粘贴 PGN 棋谱。',
          'Veuillez coller une partie PGN.'
        )
      );
      return;
    }

    const parsedChess = new Chess();
    try {
      parsedChess.loadPgn(trimmed);
    } catch {
      setParseError(
        tr(
          'Invalid PGN format. Please check the moves and try again.',
          'PGN 格式无法解析，请检查棋谱格式后重试。',
          'Format PGN invalide. Vérifiez les coups.'
        )
      );
      return;
    }

    const verboseHistory = parsedChess.history({ verbose: true });
    if (verboseHistory.length === 0) {
      setParseError(
        tr(
          'No moves found in the PGN.',
          '未在 PGN 中检测到有效着法。',
          'Aucun coup trouvé dans le PGN.'
        )
      );
      return;
    }

    const headers = parsedChess.getHeaders();
    const initialFen = headers.FEN ? headers.FEN : new Chess().fen();
    const isCustomStart = Boolean(headers.FEN);

    setParseError(null);
    setAnalyzedMoves([]);
    setAccuracy(null);
    setSelectedPly(-1);
    setStartFen(initialFen);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsAnalyzing(true);

    const effectiveDepth = Math.max(1, Math.min(20, depth));

    try {
      const uciHistory: string[] = [];
      const evalCache: {
        bestMove: string | null;
        scoreCp: number;
        mateIn: number | null;
        pv: string[];
      }[] = [];

      const totalPositions = verboseHistory.length + 1;

      for (let i = 0; i < totalPositions; i++) {
        if (controller.signal.aborted) return;
        setProgressText(`${i + 1} / ${totalPositions}`);

        const res = await wasmEngine.analyzePly(
          {
            startFen: isCustomStart ? initialFen : undefined,
            moves: [...uciHistory],
            depth: effectiveDepth,
            newGame: i === 0,
          },
          controller.signal
        );

        evalCache.push({
          bestMove: res.bestMove,
          scoreCp: res.scoreCp,
          mateIn: res.mateIn,
          pv: res.pv || [],
        });

        if (i < verboseHistory.length) {
          const mv = verboseHistory[i];
          uciHistory.push(`${mv.from}${mv.to}${mv.promotion || ''}`);
        }
      }

      if (controller.signal.aborted) return;

      const results: AnalyzedMove[] = [];
      const whiteWinLosses: number[] = [];
      const blackWinLosses: number[] = [];

      for (let i = 0; i < verboseHistory.length; i++) {
        const mv = verboseHistory[i];
        const moverColor = mv.color as 'w' | 'b';
        const nextColor: 'w' | 'b' = moverColor === 'w' ? 'b' : 'w';

        const evalBefore = evalCache[i];
        const evalAfter = evalCache[i + 1];

        const beforeWhiteCp = toWhiteCp(
          evalBefore.scoreCp,
          evalBefore.mateIn,
          moverColor
        );
        const afterWhiteCp = toWhiteCp(
          evalAfter.scoreCp,
          evalAfter.mateIn,
          nextColor
        );

        const playedUci = `${mv.from}${mv.to}${mv.promotion || ''}`;
        const isExactMatch =
          Boolean(evalBefore.bestMove) && evalBefore.bestMove === playedUci;

        const moverSign = moverColor === 'w' ? 1 : -1;
        const bestForMover = beforeWhiteCp * moverSign;
        const actualForMover = afterWhiteCp * moverSign;
        const cpLoss = isExactMatch
          ? 0
          : Math.max(0, bestForMover - actualForMover);

        const winBefore = winPercentFromCp(bestForMover);
        const winAfter = winPercentFromCp(actualForMover);
        const winLoss = isExactMatch ? 0 : Math.max(0, winBefore - winAfter);

        if (moverColor === 'w') whiteWinLosses.push(winLoss);
        else blackWinLosses.push(winLoss);

        const isBlunder = !isExactMatch && cpLoss >= 150;

        results.push({
          plyIndex: i,
          moveNumber: Math.floor(i / 2) + 1,
          color: moverColor,
          san: mv.san,
          uci: playedUci,
          from: mv.from,
          to: mv.to,
          beforeFen: mv.before,
          afterFen: mv.after,
          bestMoveUci: evalBefore.bestMove,
          bestMoveSan: uciToSan(mv.before, evalBefore.bestMove),
          evalText: formatWhiteEval(
            evalAfter.scoreCp,
            evalAfter.mateIn,
            nextColor
          ),
          evalWhiteCp: afterWhiteCp,
          cpLoss,
          isExactMatch,
          isBlunder,
          pvSan: pvToSanList(mv.before, evalBefore.pv),
        });
      }

      setAnalyzedMoves(results);
      setAccuracy({
        white: computeAccuracy(whiteWinLosses),
        black: computeAccuracy(blackWinLosses),
      });
      setSelectedPly(0);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setParseError(
          err instanceof Error ? err.message : 'Analysis failed'
        );
      }
    } finally {
      setIsAnalyzing(false);
      setProgressText('');
    }
  };

  const activeMove =
    selectedPly >= 0 && selectedPly < analyzedMoves.length
      ? analyzedMoves[selectedPly]
      : null;

  const displayFen = activeMove ? activeMove.afterFen : startFen;
  const displayLastMove = activeMove
    ? { from: activeMove.from, to: activeMove.to }
    : null;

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

          <img
            src={`${import.meta.env.BASE_URL}assets/Logo.png`}
            alt="SparkFish"
            className="w-7 h-7 rounded-md object-cover shadow-xs"
          />

          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="px-4 py-2 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-xs font-medium text-[#181A1F] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>{tr('Flip', '翻转棋盘', 'Inverser')}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-5 sm:px-8 lg:px-12 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Board & Selected Move Evaluation */}
        <div className="lg:col-span-6 space-y-4 max-w-[560px] w-full mx-auto">
          <MinimalChessBoard
            fen={displayFen}
            orientation={orientation}
            interactive={false}
            lastMove={displayLastMove}
            onAttemptMove={() => false}
          />

          {/* Board Navigation Controls */}
          {analyzedMoves.length > 0 && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedPly(-1)}
                disabled={selectedPly <= -1}
                className="p-2.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
                aria-label="Start"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedPly((p) => Math.max(-1, p - 1))}
                disabled={selectedPly <= -1}
                className="p-2.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
                aria-label="Previous move"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedPly((p) =>
                    Math.min(analyzedMoves.length - 1, p + 1)
                  )
                }
                disabled={selectedPly >= analyzedMoves.length - 1}
                className="p-2.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
                aria-label="Next move"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedPly(analyzedMoves.length - 1)}
                disabled={selectedPly >= analyzedMoves.length - 1}
                className="p-2.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] disabled:opacity-35 cursor-pointer"
                aria-label="End"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Selected Move Engine Recommendation & Eval */}
          {activeMove && (
            <div className="rounded-3xl bg-[#F2F2EF] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-tabular text-sm font-bold text-[#181A1F]">
                    {activeMove.moveNumber}
                    {activeMove.color === 'w' ? '.' : '...'} {activeMove.san}
                  </span>
                  {activeMove.isBlunder && (
                    <span className="px-2 py-0.5 rounded-full bg-[#D93829]/15 text-[#D93829] text-xs font-mono-tabular font-bold">
                      ？？？
                    </span>
                  )}
                  {activeMove.isExactMatch && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/20 text-[#065F46] text-xs font-medium">
                      {tr('Best Move', '最佳走法', 'Meilleur coup')}
                    </span>
                  )}
                </div>

                <span className="px-3 py-1 rounded-full bg-[#181A1F] text-[#FAF9F6] text-xs font-mono-tabular font-semibold">
                  Eval: {activeMove.evalText}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#4B5563]">
                <span>
                  {tr('Engine Recommendation:', '引擎推荐走法：', 'Coup recommandé :')}{' '}
                  <strong className="font-mono-tabular text-[#181A1F]">
                    {activeMove.bestMoveSan || '—'}
                  </strong>
                </span>
                {activeMove.cpLoss > 0 && (
                  <span className="font-mono-tabular text-[#6B7280]">
                    (-{(activeMove.cpLoss / 100).toFixed(2)})
                  </span>
                )}
              </div>

              {activeMove.pvSan.length > 0 && (
                <div className="text-xs font-mono-tabular text-[#6B7280] bg-[#FAF9F6] rounded-2xl px-3.5 py-2.5">
                  PV: {activeMove.pvSan.join(' ')}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Multicolored PGN Input, Depth Options, Accuracy & Move List */}
        <div className="lg:col-span-6 space-y-5">
          {!engineStatus.ready &&
            !engineStatus.cachedInBrowser &&
            !engineStatus.error && (
              <div className="flex items-center justify-center py-2">
                <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#F2F2EF]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#181A1F]" />
                  <span className="text-xs font-mono-tabular font-semibold text-[#181A1F]">
                    {engineStatus.downloadProgress}%
                  </span>
                </div>
              </div>
            )}

          {engineStatus.error && (
            <div className="rounded-2xl bg-[#F2F2EF] px-4 py-3 flex items-center gap-2 text-xs text-[#D93829] font-mono-tabular break-all">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{engineStatus.error}</span>
            </div>
          )}

          {/* Multicolored Border PGN Input Box */}
          <div className="p-[2.5px] rounded-3xl bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] via-[#10B981] via-[#3B82F6] to-[#8B5CF6] shadow-[0_14px_32px_-16px_rgba(24,26,31,0.2)]">
            <div className="rounded-[calc(1.5rem-2.5px)] bg-[#FAF9F6] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono-tabular font-semibold text-[#181A1F]">
                  PGN
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPgnText(SAMPLE_PGN);
                      setParseError(null);
                    }}
                    className="px-3 py-1 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-[11px] font-medium text-[#181A1F] cursor-pointer transition-colors"
                  >
                    {tr('Sample PGN', '填入示例棋谱', 'Exemple PGN')}
                  </button>
                  {pgnText && (
                    <button
                      type="button"
                      onClick={() => setPgnText('')}
                      className="px-3 py-1 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-[11px] font-medium text-[#6B7280] cursor-pointer transition-colors"
                    >
                      {tr('Clear', '清空', 'Effacer')}
                    </button>
                  )}
                </div>
              </div>

              <textarea
                value={pgnText}
                onChange={(e) => setPgnText(e.target.value)}
                rows={5}
                placeholder={tr(
                  'Paste PGN here (e.g. 1. e4 e5 2. Nf3 Nc6 ...)',
                  '在此粘贴或输入 PGN 棋谱（例如：1. e4 e5 2. Nf3 Nc6 ...）',
                  'Collez votre PGN ici...'
                )}
                className="w-full resize-y bg-[#F2F2EF]/60 focus:bg-[#F2F2EF] rounded-2xl p-3.5 text-xs font-mono-tabular text-[#181A1F] placeholder:text-[#9CA3AF] focus:outline-none transition-colors"
              />
            </div>
          </div>

          {/* Analysis Options Toggle + Analyze Action */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShowOptions((s) => !s)}
                className={`px-4 py-2.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  showOptions
                    ? 'bg-[#181A1F] text-[#FAF9F6]'
                    : 'bg-[#F2F2EF] hover:bg-[#EAEAE5] text-[#181A1F]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>
                  {tr('Analysis Options', '分析选项', "Options d'analyse")} (Depth {depth})
                </span>
              </button>

              {isAnalyzing ? (
                <button
                  type="button"
                  onClick={handleStopAnalysis}
                  className="flex-1 py-2.5 px-6 rounded-full bg-[#D93829] hover:bg-[#B91C1C] text-[#FAF9F6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>
                    {tr('Stop', '停止分析', 'Arrêter')} ({progressText})
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartAnalysis}
                  disabled={!engineStatus.ready}
                  className="flex-1 py-2.5 px-6 rounded-full bg-[#181A1F] hover:bg-[#272A33] disabled:opacity-40 text-[#FAF9F6] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>{tr('Analyze', '开始分析', 'Analyser')}</span>
                </button>
              )}
            </div>

            {showOptions && (
              <div className="rounded-3xl bg-[#F2F2EF] p-4 sm:p-5 space-y-3">
                <div className="text-xs font-mono-tabular text-[#6B7280]">
                  {tr(
                    'Search Depth per Move (1–20)',
                    '每步分析深度（可点选或自定义 1–20）',
                    'Profondeur par coup (1–20)'
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {DEPTH_PRESETS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDepth(d);
                        setDepthInput(String(d));
                      }}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-mono-tabular font-medium cursor-pointer transition-colors ${
                        depth === d
                          ? 'bg-[#181A1F] text-[#FAF9F6]'
                          : 'bg-[#FAF9F6] text-[#181A1F] hover:bg-[#EAEAE5]'
                      }`}
                    >
                      Depth {d}
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1.5 ml-auto">
                    <span className="text-xs text-[#6B7280]">
                      {tr('Custom:', '自定义:', 'Perso :')}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={depthInput}
                      onChange={(e) => handleDepthChange(e.target.value)}
                      className="w-16 px-2.5 py-1.5 rounded-full bg-[#FAF9F6] text-xs font-mono-tabular text-center text-[#181A1F] focus:outline-none focus:ring-2 focus:ring-[#181A1F]/20"
                    />
                  </div>
                </div>
              </div>
            )}

            {parseError && (
              <div className="rounded-2xl bg-[#D93829]/10 px-4 py-2.5 text-xs text-[#D93829] font-medium">
                {parseError}
              </div>
            )}
          </div>

          {/* White & Black Accuracy */}
          {accuracy && (
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-3xl bg-[#F2F2EF] p-4 sm:p-5 flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-xs text-[#6B7280]">
                    {tr('White Accuracy', '白方精确度', 'Précision Blancs')}
                  </div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#181A1F]">
                    {accuracy.white}%
                  </div>
                </div>
                <span className="w-4 h-4 rounded-full bg-[#FAF9F6] ring-1 ring-[#181A1F]/20" />
              </div>

              <div className="rounded-3xl bg-[#181A1F] text-[#FAF9F6] p-4 sm:p-5 flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-xs text-[#FAF9F6]/65">
                    {tr('Black Accuracy', '黑方精确度', 'Précision Noirs')}
                  </div>
                  <div className="font-mono-tabular text-2xl font-bold">
                    {accuracy.black}%
                  </div>
                </div>
                <span className="w-4 h-4 rounded-full bg-[#181A1F] ring-1 ring-[#FAF9F6]/40" />
              </div>
            </div>
          )}

          {/* Analyzed Move List */}
          {analyzedMoves.length > 0 && (
            <div className="rounded-3xl bg-[#F2F2EF] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#6B7280]">
                <span>
                  {tr(
                    'Click any move to inspect evaluation & best move',
                    '点击任意步数查看引擎推荐走法与 Eval 分数',
                    'Cliquez sur un coup pour voir l’évaluation'
                  )}
                </span>
                <span className="font-mono-tabular">
                  {analyzedMoves.length} {tr('plies', '半回合', 'demi-coups')}
                </span>
              </div>

              <div className="max-h-[340px] overflow-y-auto grid grid-cols-2 gap-2 pr-1">
                {analyzedMoves.map((mv) => {
                  const isSelected = selectedPly === mv.plyIndex;
                  return (
                    <button
                      key={mv.plyIndex}
                      type="button"
                      onClick={() => setSelectedPly(mv.plyIndex)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono-tabular transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#181A1F]'
                          : ''
                      } ${
                        mv.isExactMatch
                          ? 'bg-[#10B981]/20 text-[#065F46] hover:bg-[#10B981]/30 font-semibold'
                          : mv.isBlunder
                          ? 'bg-[#FAF9F6] text-[#D93829] hover:bg-[#FEE2E2]/60 font-semibold'
                          : 'bg-[#FAF9F6] text-[#181A1F] hover:bg-[#EAEAE5]'
                      }`}
                    >
                      <span className="truncate">
                        <span className="opacity-60 mr-1">
                          {mv.moveNumber}
                          {mv.color === 'w' ? '.' : '...'}
                        </span>
                        {mv.san}
                        {mv.isBlunder && (
                          <span className="ml-1 text-[#D93829] font-bold">
                            ？？？
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] opacity-75 shrink-0">
                        {mv.evalText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
