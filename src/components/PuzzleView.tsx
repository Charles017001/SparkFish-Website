import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  ArrowUpDown,
  Volume2,
  VolumeX,
  ExternalLink,
  Lightbulb,
  ArrowRight,
  Loader2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Sparkles,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { playChessSound } from '../utils/chessSounds';
import { wasmEngine, WasmEngineStatus } from '../utils/wasmEngine';
import { AppLang } from './OverviewSection';
import { startLichessOAuth } from '../utils/lichessOAuth';
import {
  LichessPuzzle,
  fetchNextLichessPuzzle,
  fetchLichessPuzzleRating,
  submitLichessPuzzleAndGetNext,
} from '../utils/lichessPuzzles';

interface PuzzleViewProps {
  lang: AppLang;
  lichessUsername: string | null | undefined;
  onBack: () => void;
}

type PuzzleStatus = 'loading' | 'playing' | 'wrong' | 'solved' | 'reauth' | 'error';

interface PuzzleAnalysisResult {
  bestMoveSan: string;
  evalText: string;
  depth: number;
  pvSan: string[];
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

function uciToSan(fenStr: string, uci: string | null): string {
  if (!uci || uci.length < 4) return '—';
  try {
    const c = new Chess(fenStr);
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

function pvToSan(fenStr: string, pv: string[]): string[] {
  const out: string[] = [];
  try {
    const c = new Chess(fenStr);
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

export const PuzzleView: React.FC<PuzzleViewProps> = ({
  lang,
  lichessUsername,
  onBack,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [puzzleRating, setPuzzleRating] = useState<number | null>(null);
  const [puzzle, setPuzzle] = useState<LichessPuzzle | null>(null);
  const [fen, setFen] = useState<string>(new Chess().fen());
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(
    null
  );
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [status, setStatus] = useState<PuzzleStatus>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hintMove, setHintMove] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [solvedCount, setSolvedCount] = useState<number>(0);
  const [hadMistake, setHadMistake] = useState<boolean>(false);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] =
    useState<PuzzleAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [engineStatus, setEngineStatus] = useState<WasmEngineStatus>({
    ready: wasmEngine.isReady(),
    downloading: false,
    downloadProgress: wasmEngine.isReady() ? 100 : 0,
    cachedInBrowser: false,
    error: null,
  });
  const [autoNext, setAutoNext] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sf_puzzle_auto_next') === 'true';
    } catch {
      return false;
    }
  });

  const chessRef = useRef<Chess>(new Chess());
  const replyTimerRef = useRef<number | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const engineUsedRef = useRef<boolean>(false);
  const submittedIdsRef = useRef<Set<string>>(new Set());

  const toggleAutoNext = () => {
    setAutoNext((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sf_puzzle_auto_next', String(next));
      } catch {
        // ignore storage errors
      }
      if (!next && autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = null;
      }
      return next;
    });
  };

  const applyPuzzle = useCallback((next: LichessPuzzle) => {
    const chess = new Chess(next.startFen);
    chessRef.current = chess;
    setPuzzle(next);
    setFen(next.startFen);
    setLastMove(next.opponentLastMove);
    setOrientation(next.playerColor);
    setStepIndex(0);
    setHadMistake(false);
    setHintMove(null);
    setAnalysisResult(null);
    setAnalysisError(null);
    setAnalyzing(false);
    analyzeAbortRef.current?.abort();
    setStatus('playing');
  }, []);

  const loadNextPuzzle = useCallback(
    async (prevPuzzle?: LichessPuzzle | null, prevWon?: boolean, prevRated?: boolean) => {
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
        replyTimerRef.current = null;
      }
      if (autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = null;
      }
      setStatus('loading');
      setErrorMsg(null);
      setHintMove(null);

      try {
        if (prevPuzzle && !submittedIdsRef.current.has(prevPuzzle.id)) {
          submittedIdsRef.current.add(prevPuzzle.id);
          const batchRes = await submitLichessPuzzleAndGetNext({
            id: prevPuzzle.id,
            win: Boolean(prevWon),
            rated: Boolean(prevRated),
            angle: 'mix',
          });
          if (batchRes.rating !== null) {
            setPuzzleRating(batchRes.rating);
          }
          if (batchRes.nextPuzzle) {
            applyPuzzle(batchRes.nextPuzzle);
            return;
          }
        }

        const next = await fetchNextLichessPuzzle({ difficulty: 'normal' });
        applyPuzzle(next);
      } catch (err) {
        const code = err instanceof Error ? err.message : '';
        if (
          code === 'LICHESS_TOKEN_MISSING' ||
          code === 'LICHESS_PUZZLE_SCOPE_REQUIRED'
        ) {
          setStatus('reauth');
        } else {
          setErrorMsg(
            code || tr('Failed to load puzzle.', '谜题加载失败。', 'Échec du chargement.')
          );
          setStatus('error');
        }
      }
    },
    [applyPuzzle, lang]
  );

  useEffect(() => {
    if (!lichessUsername) {
      setStatus('reauth');
      return;
    }
    const controller = new AbortController();
    fetchLichessPuzzleRating(lichessUsername, controller.signal)
      .then((rating) => setPuzzleRating(rating))
      .catch(() => {});
    void loadNextPuzzle();
    return () => {
      controller.abort();
      analyzeAbortRef.current?.abort();
      if (replyTimerRef.current !== null) {
        window.clearTimeout(replyTimerRef.current);
      }
      if (autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
      }
      if (engineUsedRef.current) {
        wasmEngine.terminate();
      }
    };
  }, [lichessUsername, loadNextPuzzle]);

  useEffect(() => {
    const unsub = wasmEngine.subscribe(setEngineStatus);
    return () => unsub();
  }, []);

  const handleAnalyzePosition = async () => {
    if (analyzing) return;
    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    engineUsedRef.current = true;
    setAnalyzing(true);
    setAnalysisError(null);
    setAnalysisResult(null);

    try {
      const targetFen = fen;
      const sideToMove: 'w' | 'b' =
        targetFen.split(' ')[1] === 'b' ? 'b' : 'w';
      const res = await wasmEngine.analyzePly(
        {
          startFen: targetFen,
          depth: 12,
          newGame: true,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setAnalysisResult({
        bestMoveSan: uciToSan(targetFen, res.bestMove),
        evalText: formatWhiteEval(res.scoreCp, res.mateIn, sideToMove),
        depth: res.depth || 12,
        pvSan: pvToSan(targetFen, res.pv || []),
      });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setAnalysisError(
          err instanceof Error
            ? err.message
            : tr('Engine analysis failed.', '引擎分析失败。', "Échec de l'analyse.")
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setAnalyzing(false);
      }
    }
  };

  const handlePlayerMove = (
    from: string,
    to: string,
    promotion?: string
  ): boolean => {
    if (!puzzle || (status !== 'playing' && status !== 'wrong')) return false;
    const expectedUci = puzzle.solution[stepIndex];
    if (!expectedUci) return false;

    const chess = chessRef.current;
    let legalMove;
    try {
      legalMove = chess.move({ from, to, promotion });
    } catch {
      return false;
    }
    if (!legalMove) return false;

    const playedUci = `${legalMove.from}${legalMove.to}${legalMove.promotion || ''}`;
    if (playedUci !== expectedUci) {
      // Revert wrong move and prompt retry
      chess.undo();
      setHadMistake(true);
      if (soundEnabled) playChessSound('move');
      setStatus('wrong');
      return false;
    }

    setFen(chess.fen());
    setLastMove({ from: legalMove.from, to: legalMove.to });
    setHintMove(null);

    const nextIdx = stepIndex + 1;
    if (nextIdx >= puzzle.solution.length) {
      setStepIndex(nextIdx);
      setStatus('solved');
      setSolvedCount((c) => c + 1);
      if (soundEnabled) playChessSound('end');
      if (autoNext) {
        const solvedPuzzle = puzzle;
        const wonFirstTry = !hadMistake;
        autoNextTimerRef.current = window.setTimeout(() => {
          autoNextTimerRef.current = null;
          void loadNextPuzzle(solvedPuzzle, wonFirstTry, true);
        }, 900);
      }
      return true;
    }

    if (soundEnabled) {
      if (chess.inCheck()) playChessSound('check');
      else if (legalMove.captured) playChessSound('capture');
      else playChessSound('move');
    }

    setStatus('playing');
    setStepIndex(nextIdx);

    // Auto-play opponent's reply move from solution
    const replyUci = puzzle.solution[nextIdx];
    if (replyUci && replyUci.length >= 4) {
      replyTimerRef.current = window.setTimeout(() => {
        try {
          const reply = chess.move({
            from: replyUci.slice(0, 2),
            to: replyUci.slice(2, 4),
            promotion: replyUci.length > 4 ? replyUci[4] : undefined,
          });
          if (reply) {
            setFen(chess.fen());
            setLastMove({ from: reply.from, to: reply.to });
            setStepIndex(nextIdx + 1);
            if (soundEnabled) {
              if (chess.inCheck()) playChessSound('check');
              else if (reply.captured) playChessSound('capture');
              else playChessSound('move');
            }
          }
        } catch {
          // ignore
        }
      }, 360);
    }

    return true;
  };

  const handleHint = () => {
    if (!puzzle || status === 'solved') return;
    const expected = puzzle.solution[stepIndex];
    if (!expected || expected.length < 4) return;
    try {
      const c = new Chess(fen);
      const m = c.move({
        from: expected.slice(0, 2),
        to: expected.slice(2, 4),
        promotion: expected.length > 4 ? expected[4] : undefined,
      });
      setHintMove(m ? m.san : expected);
    } catch {
      setHintMove(expected);
    }
  };

  return (
    <div className="h-dvh overflow-hidden bg-[#FAF9F6] text-[#181A1F] flex flex-col">
      {/* Minimal Header */}
      <header className="shrink-0 bg-[#FAF9F6]/90 backdrop-blur-md border-b border-[#181A1F]/8">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] hover:text-[#181A1F] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{tr('Back', '返回', 'Retour')}</span>
          </button>

          <div className="inline-flex items-center gap-3 text-xs font-mono-tabular">
            {lichessUsername && (
              <span className="px-3 py-1 rounded-full bg-[#F2F2EF] font-semibold text-[#181A1F]">
                @{lichessUsername}
              </span>
            )}
            {puzzleRating !== null && (
              <span className="px-3 py-1 rounded-full bg-[#8B5CF6]/12 text-[#6D28D9] font-bold">
                {tr('Rating', '谜题分', 'Classement')} {puzzleRating}
              </span>
            )}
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

      {/* Main Single-Viewport Stage */}
      <main className="flex-1 min-h-0 overflow-hidden max-w-[1160px] w-full mx-auto px-3 sm:px-8 py-3 sm:py-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-10 items-center">
        {/* Left: Board */}
        <div className="lg:col-span-7 h-full min-h-0 flex items-center justify-center">
          <div className="w-full max-w-[min(100%,calc(100dvh-9rem))] flex items-center gap-2.5">
            <div className="flex-1 min-w-0 p-[2px] rounded-[18px] bg-gradient-to-br from-[#8B5CF6] via-[#EC4899] to-[#F59E0B] shadow-sm">
              <div className="rounded-[16px] overflow-hidden bg-[#FAF9F6]">
                <MinimalChessBoard
                  fen={fen}
                  orientation={orientation}
                  interactive={status === 'playing' || status === 'wrong'}
                  lastMove={lastMove}
                  onAttemptMove={handlePlayerMove}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              aria-label="Flip board"
              className="w-9 h-9 rounded-full bg-[#F2F2EF] hover:bg-[#181A1F] text-[#181A1F] hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Right: Puzzle Status & Controls */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {status === 'reauth' ? (
            <div className="rounded-3xl bg-[#F2F2EF] p-6 space-y-4 text-center">
              <div className="text-sm font-semibold text-[#181A1F]">
                {tr(
                  'Re-authorize Lichess to load puzzles',
                  '需要重新授权 Lichess 以开启在线谜题',
                  'Réautorisez Lichess pour charger les exercices'
                )}
              </div>
              <button
                type="button"
                onClick={() => startLichessOAuth().catch(() => {})}
                className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#EC4899] to-[#F59E0B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all hover:-translate-y-0.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>
                  {tr('Authorize Lichess', '重新授权 Lichess', 'Autoriser Lichess')}
                </span>
              </button>
            </div>
          ) : (
            <div className="rounded-3xl bg-[#F2F2EF] p-5 space-y-4">
              {/* Puzzle Meta Row */}
              <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
                <span className="font-semibold text-[#181A1F]">
                  {puzzle
                    ? tr(
                        `Puzzle #${puzzle.id} · ${puzzle.rating}`,
                        `谜题 #${puzzle.id} · 难度 ${puzzle.rating}`,
                        `Exercice #${puzzle.id} · ${puzzle.rating}`
                      )
                    : tr('Mixed Mode', '综合模式', 'Mode mixte')}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleAutoNext}
                    aria-pressed={autoNext}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                      autoNext
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[#FAF9F6] text-[#6B7280] hover:text-[#181A1F]'
                    }`}
                  >
                    {tr('Auto Next', '自动下一题', 'Auto')}
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FAF9F6] text-[#4B5563]">
                    {tr('Solved', '已解', 'Résolus')}: {solvedCount}
                  </span>
                </div>
              </div>

              {/* Turn / Status Pill */}
              {status === 'loading' && (
                <div className="rounded-2xl bg-[#FAF9F6] px-4 py-3 flex items-center justify-center gap-2 text-xs font-mono-tabular text-[#4B5563]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{tr('Loading puzzle...', '正在获取谜题...', 'Chargement...')}</span>
                </div>
              )}

              {status === 'playing' && puzzle && (
                <div className="rounded-2xl bg-[#FAF9F6] px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-[#181A1F]">
                  <span
                    className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                      puzzle.playerColor === 'w'
                        ? 'bg-[#FAF9F6] ring-1 ring-[#181A1F]/35'
                        : 'bg-[#181A1F]'
                    }`}
                  />
                  <span>
                    {puzzle.playerColor === 'w'
                      ? tr('White to move', '轮到白方走棋', 'Trait aux Blancs')
                      : tr('Black to move', '轮到黑方走棋', 'Trait aux Noirs')}
                  </span>
                </div>
              )}

              {status === 'wrong' && (
                <div className="rounded-2xl bg-[#D93829]/12 px-4 py-3 flex items-center gap-2 text-sm font-semibold text-[#D93829]">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {tr('Not the best move — try again', '不是最佳走法，再试试', 'Pas le meilleur coup, réessayez')}
                  </span>
                </div>
              )}

              {status === 'solved' && (
                <div className="rounded-2xl bg-[#10B981]/15 px-4 py-3 flex items-center gap-2 text-sm font-semibold text-[#065F46]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{tr('Puzzle solved!', '解谜成功！', 'Résolu !')}</span>
                </div>
              )}

              {status === 'error' && errorMsg && (
                <div className="rounded-2xl bg-[#D93829]/10 px-4 py-3 text-xs text-[#D93829] font-medium">
                  {errorMsg}
                </div>
              )}

              {hintMove && (
                <div className="rounded-2xl bg-[#F59E0B]/15 px-4 py-2.5 text-xs font-mono-tabular font-semibold text-[#92400E]">
                  {tr('Hint:', '提示：', 'Indice :')} {hintMove}
                </div>
              )}

              {/* Engine Analysis Result Card */}
              {analyzing && (
                <div className="rounded-2xl bg-[#FAF9F6] px-4 py-3 flex items-center justify-center gap-2 text-xs font-mono-tabular text-[#4B5563]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8B5CF6]" />
                  <span>
                    {engineStatus.downloading && !engineStatus.cachedInBrowser
                      ? `${engineStatus.downloadProgress}%`
                      : tr('Analyzing...', 'SparkFish 分析中...', 'Analyse...')}
                  </span>
                </div>
              )}

              {analysisError && (
                <div className="rounded-2xl bg-[#D93829]/10 px-4 py-2.5 text-xs text-[#D93829] font-medium">
                  {analysisError}
                </div>
              )}

              {analysisResult && (
                <div className="rounded-2xl bg-[#FAF9F6] p-3.5 space-y-2 border border-[#8B5CF6]/20">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#181A1F]">
                      {tr('Best Move:', '最佳走法：', 'Meilleur coup :')}{' '}
                      <strong className="font-mono-tabular text-[#6D28D9]">
                        {analysisResult.bestMoveSan}
                      </strong>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#181A1F] text-[#FAF9F6] font-mono-tabular text-[11px] font-semibold">
                      Eval: {analysisResult.evalText}
                    </span>
                  </div>
                  {analysisResult.pvSan.length > 0 && (
                    <div className="text-[11px] font-mono-tabular text-[#6B7280]">
                      D{analysisResult.depth} · PV: {analysisResult.pvSan.join(' ')}
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                {hadMistake && status !== 'solved' && puzzle && (
                  <button
                    type="button"
                    onClick={() => void handleAnalyzePosition()}
                    disabled={analyzing}
                    className="flex-1 py-2.5 px-4 rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#EC4899] to-[#F59E0B] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all hover:opacity-95 cursor-pointer"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{tr('Analyze', '分析', 'Analyser')}</span>
                  </button>
                )}

                {status !== 'solved' && puzzle && (
                  <button
                    type="button"
                    onClick={handleHint}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#FAF9F6] hover:bg-[#EAEAE5] text-xs font-semibold text-[#181A1F] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{tr('Hint', '提示', 'Indice')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (puzzle && status === 'solved') {
                      void loadNextPuzzle(puzzle, !hadMistake, true);
                    } else if (puzzle) {
                      void loadNextPuzzle(puzzle, false, false);
                    } else {
                      void loadNextPuzzle();
                    }
                  }}
                  disabled={status === 'loading'}
                  className="flex-1 py-2.5 px-5 rounded-full bg-[#181A1F] hover:bg-[#272A33] disabled:opacity-45 text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>{tr('Next Puzzle', '下一题', 'Suivant')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {puzzle && puzzle.gameId && (
                <div className="pt-1 flex justify-end">
                  <a
                    href={`https://lichess.org/training/${encodeURIComponent(puzzle.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-mono-tabular text-[#6B7280] hover:text-[#181A1F] inline-flex items-center gap-1 transition-colors"
                  >
                    <span>lichess.org/training/{puzzle.id}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
