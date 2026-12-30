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
  Download,
  Copy,
  Check,
  Cloud,
  Trash2,
  FolderOpen,
  User,
  Link2,
} from 'lucide-react';
import { MinimalChessBoard } from './MinimalChessBoard';
import { NnueNeuralBackground } from './NnueNeuralBackground';
import { BookSticker } from './BookStickers';
import { wasmEngine, WasmEngineStatus } from '../utils/wasmEngine';
import { AppLang } from './OverviewSection';
import {
  UserProfile,
  StoredAnalysisSummary,
  MAX_SAVED_ANALYSES,
  listCloudAnalyses,
  getCloudAnalysisById,
  saveCloudAnalysis,
  deleteCloudAnalysis,
} from '../utils/cloudAnalyses';
import {
  LichessImportedGame,
  fetchLichessUserGames,
} from '../utils/lichessOAuth';

interface PgnAnalysisViewProps {
  lang: AppLang;
  onBack: () => void;
  user: UserProfile | null;
  onOpenAuth: () => void;
}

type MoveRating = 'best' | 'ok' | 'inaccuracy' | 'mistake' | 'blunder';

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
  winPctWhite: number;
  cpLoss: number;
  isExactMatch: boolean;
  isBlunder: boolean;
  rating: MoveRating;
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
  user,
  onOpenAuth,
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
  const [pgnHeaders, setPgnHeaders] = useState<Record<string, string | null>>({});
  const [startWinPctWhite, setStartWinPctWhite] = useState<number>(50);
  const [startEvalText, setStartEvalText] = useState<string>('0.00');
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [selectedPly, setSelectedPly] = useState<number>(-1); // -1 = start position
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [copiedPgn, setCopiedPgn] = useState<boolean>(false);
  const [accuracy, setAccuracy] = useState<{
    white: number;
    black: number;
  } | null>(null);

  // Cloud analyses state
  const [cloudList, setCloudList] = useState<StoredAnalysisSummary[]>([]);
  const [cloudOpen, setCloudOpen] = useState<boolean>(false);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);
  const [cloudSaving, setCloudSaving] = useState<boolean>(false);
  const [cloudMessage, setCloudMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [saveTitle, setSaveTitle] = useState<string>('');
  const [activeCloudId, setActiveCloudId] = useState<string | null>(null);

  // Lichess import state
  const [lichessImportOpen, setLichessImportOpen] = useState<boolean>(false);
  const [lichessGames, setLichessGames] = useState<LichessImportedGame[]>([]);
  const [lichessGamesLoading, setLichessGamesLoading] = useState<boolean>(false);
  const [lichessGamesError, setLichessGamesError] = useState<string | null>(null);

  const handleOpenLichessImport = async () => {
    const next = !lichessImportOpen;
    setLichessImportOpen(next);
    if (!next || !user?.lichessUsername) return;
    setLichessGamesLoading(true);
    setLichessGamesError(null);
    try {
      const items = await fetchLichessUserGames(user.lichessUsername, 20);
      setLichessGames(items);
    } catch (err) {
      setLichessGamesError(
        err instanceof Error ? err.message : 'Failed to load Lichess games'
      );
    } finally {
      setLichessGamesLoading(false);
    }
  };

  const handleSelectLichessGame = (g: LichessImportedGame) => {
    setPgnText(g.pgn);
    setSaveTitle(`${g.whiteName} vs ${g.blackName}`.slice(0, 120));
    setParseError(null);
    setLichessImportOpen(false);
  };

  const refreshCloudList = async () => {
    if (!user) {
      setCloudList([]);
      return;
    }
    setCloudLoading(true);
    try {
      const items = await listCloudAnalyses();
      setCloudList(items);
    } catch {
      // ignore transient errors
    } finally {
      setCloudLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setCloudList([]);
      setActiveCloudId(null);
      return;
    }
    void refreshCloudList();
  }, [user?.id]);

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
    setPgnHeaders(headers);
    setCopiedPgn(false);
    setActiveCloudId(null);
    setCloudMessage(null);
    const defaultTitle =
      headers.White && headers.Black
        ? `${headers.White} vs ${headers.Black}`
        : headers.Event || 'SparkFish Analysis';
    setSaveTitle(defaultTitle.slice(0, 120));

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
        const rating: MoveRating = isExactMatch
          ? 'best'
          : cpLoss >= 150
          ? 'blunder'
          : cpLoss >= 100
          ? 'mistake'
          : cpLoss >= 50
          ? 'inaccuracy'
          : 'ok';
        const winPctWhite = winPercentFromCp(afterWhiteCp);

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
          winPctWhite,
          cpLoss,
          isExactMatch,
          isBlunder,
          rating,
          pvSan: pvToSanList(mv.before, evalBefore.pv),
        });
      }

      const initSide: 'w' | 'b' = initialFen.split(' ')[1] === 'b' ? 'b' : 'w';
      const initWhiteCp = evalCache[0]
        ? toWhiteCp(evalCache[0].scoreCp, evalCache[0].mateIn, initSide)
        : 0;
      setStartWinPctWhite(winPercentFromCp(initWhiteCp));
      setStartEvalText(
        evalCache[0]
          ? formatWhiteEval(evalCache[0].scoreCp, evalCache[0].mateIn, initSide)
          : '0.00'
      );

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
  const displayEvalText = activeMove ? activeMove.evalText : startEvalText;
  const displayWhitePct = activeMove ? activeMove.winPctWhite : startWinPctWhite;

  const ratingSymbol = (rating: MoveRating): string => {
    if (rating === 'blunder') return '??';
    if (rating === 'mistake') return '?';
    if (rating === 'inaccuracy') return '?!';
    return '';
  };

  const buildAnnotatedPgn = (): string => {
    const headerLines: string[] = [];
    const mergedHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(pgnHeaders)) {
      if (v) mergedHeaders[k] = v;
    }
    if (!mergedHeaders.Event) mergedHeaders.Event = 'SparkFish Analysis';
    mergedHeaders.Annotator = `SparkFish WASM (Depth ${depth})`;
    for (const [k, v] of Object.entries(mergedHeaders)) {
      headerLines.push(`[${k} "${v.replace(/"/g, '\\"')}"]`);
    }

    const moveTokens: string[] = [];
    for (const mv of analyzedMoves) {
      const prefix = mv.color === 'w' ? `${mv.moveNumber}. ` : '';
      const sym = ratingSymbol(mv.rating);
      const bestHint =
        !mv.isExactMatch && mv.bestMoveSan && sym
          ? ` Best: ${mv.bestMoveSan}`
          : '';
      const comment = `{ [%eval ${mv.evalText}]${bestHint} }`;
      moveTokens.push(`${prefix}${mv.san}${sym} ${comment}`);
    }

    return `${headerLines.join('\n')}\n\n${moveTokens.join(' ')}\n`;
  };

  const handleDownloadAnnotatedPgn = () => {
    if (analyzedMoves.length === 0) return;
    const blob = new Blob([buildAnnotatedPgn()], {
      type: 'application/x-chess-pgn;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sparkfish-annotated.pgn';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveToCloud = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (analyzedMoves.length === 0 || !accuracy) return;
    setCloudSaving(true);
    setCloudMessage(null);
    try {
      const saved = await saveCloudAnalysis({
        title:
          saveTitle.trim() ||
          (pgnHeaders.White && pgnHeaders.Black
            ? `${pgnHeaders.White} vs ${pgnHeaders.Black}`
            : 'SparkFish Analysis'),
        pgn: pgnText,
        startFen,
        depth,
        moveCount: analyzedMoves.length,
        whiteAccuracy: accuracy.white,
        blackAccuracy: accuracy.black,
        headers: pgnHeaders,
        startEval: {
          winPctWhite: startWinPctWhite,
          evalText: startEvalText,
        },
        moves: analyzedMoves,
      });
      setActiveCloudId(saved.id);
      setCloudList((prev) => [saved, ...prev.filter((i) => i.id !== saved.id)]);
      setCloudMessage({
        type: 'ok',
        text: tr('Saved to cloud.', '已保存到云端。', 'Enregistré dans le cloud.'),
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setCloudMessage({
        type: 'err',
        text:
          code === 'LIMIT_REACHED'
            ? tr(
                'Limit reached (100 games). Delete an old record first.',
                '已达到 100 局上限，请先删除旧记录再保存。',
                'Limite atteinte (100 parties). Supprimez un ancien enregistrement.'
              )
            : code || tr('Save failed.', '保存失败。', 'Échec de la sauvegarde.'),
      });
    } finally {
      setCloudSaving(false);
    }
  };

  const handleLoadFromCloud = async (id: string) => {
    setCloudLoading(true);
    setCloudMessage(null);
    try {
      const full = await getCloudAnalysisById(id);
      setPgnText(full.pgn || '');
      setStartFen(full.start_fen || new Chess().fen());
      setPgnHeaders(full.headers_json || {});
      setDepth(full.depth || 10);
      setDepthInput(String(full.depth || 10));
      setStartWinPctWhite(full.start_eval_json?.winPctWhite ?? 50);
      setStartEvalText(full.start_eval_json?.evalText ?? '0.00');
      const restoredMoves = Array.isArray(full.moves_json)
        ? (full.moves_json as AnalyzedMove[])
        : [];
      setAnalyzedMoves(restoredMoves);
      setAccuracy({
        white: Number(full.white_accuracy),
        black: Number(full.black_accuracy),
      });
      setSaveTitle(full.title || '');
      setActiveCloudId(full.id);
      setSelectedPly(restoredMoves.length > 0 ? 0 : -1);
      setParseError(null);
      setCopiedPgn(false);
    } catch (err) {
      setCloudMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : tr('Failed to load record.', '加载记录失败。', 'Échec du chargement.'),
      });
    } finally {
      setCloudLoading(false);
    }
  };

  const handleDeleteFromCloud = async (id: string) => {
    try {
      await deleteCloudAnalysis(id);
      setCloudList((prev) => prev.filter((item) => item.id !== id));
      if (activeCloudId === id) setActiveCloudId(null);
    } catch {
      setCloudMessage({
        type: 'err',
        text: tr('Delete failed.', '删除失败。', 'Échec de la suppression.'),
      });
    }
  };

  const handleCopyAnnotatedPgn = async () => {
    if (analyzedMoves.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildAnnotatedPgn());
      setCopiedPgn(true);
      window.setTimeout(() => setCopiedPgn(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const ratingCounts = analyzedMoves.reduce(
    (acc, mv) => {
      acc[mv.rating] += 1;
      return acc;
    },
    { best: 0, ok: 0, inaccuracy: 0, mistake: 0, blunder: 0 } as Record<
      MoveRating,
      number
    >
  );

  // Advantage chart SVG points (index 0 = start pos, 1..N = after each ply)
  const chartPoints = [
    { ply: -1, pct: startWinPctWhite, rating: 'ok' as MoveRating, label: startEvalText },
    ...analyzedMoves.map((mv) => ({
      ply: mv.plyIndex,
      pct: mv.winPctWhite,
      rating: mv.rating,
      label: `${mv.moveNumber}${mv.color === 'w' ? '.' : '...'} ${mv.san} (${mv.evalText})`,
    })),
  ];
  const chartW = 520;
  const chartH = 92;
  const chartPadX = 6;
  const chartPadY = 6;
  const toChartX = (idx: number) =>
    chartPoints.length <= 1
      ? chartPadX
      : chartPadX + (idx / (chartPoints.length - 1)) * (chartW - chartPadX * 2);
  const toChartY = (pct: number) =>
    chartPadY + ((100 - Math.max(0, Math.min(100, pct))) / 100) * (chartH - chartPadY * 2);
  const linePath = chartPoints
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${toChartX(i).toFixed(1)},${toChartY(pt.pct).toFixed(1)}`)
    .join(' ');
  const areaPath =
    chartPoints.length > 0
      ? `${linePath} L${toChartX(chartPoints.length - 1).toFixed(1)},${(chartH - chartPadY).toFixed(1)} L${toChartX(0).toFixed(1)},${(chartH - chartPadY).toFixed(1)} Z`
      : '';
  const selectedChartIdx = selectedPly + 1;

  return (
    <div className="relative min-h-screen bg-transparent text-[#161616] flex flex-col p-2 sm:p-4 lg:p-5">
      <NnueNeuralBackground subtle />

      {/* Outer open field-journal shell */}
      <div className="relative z-10 flex-1 max-w-[1460px] w-full mx-auto flex flex-col sf-book-shell">
        <BookSticker
          kind="lens-board"
          className="hidden xl:block w-20 h-20 absolute -top-6 -left-6 -rotate-12 z-30"
        />
        <BookSticker
          kind="postage-compass"
          className="hidden xl:block w-16 h-16 absolute -bottom-5 -right-5 rotate-12 z-30"
        />

        <div className="flex-1 flex flex-col sf-book-page rounded-[15px] sm:rounded-[20px] overflow-hidden border border-[#161616]/15">
          <header className="sticky top-0 z-20 shrink-0 bg-[#EFE9DA] border-b border-[#161616]/12">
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
                  {tr('Analysis · SparkFish', '分析 · SparkFish', 'Analyse · SparkFish')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCloudOpen((v) => !v);
                      if (!cloudOpen) void refreshCloudList();
                    }}
                    className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-mono-tabular font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      cloudOpen
                        ? 'bg-[#161616] text-[#F4F0E6] border-[#161616]'
                        : 'bg-[#F4F0E6] hover:bg-[#EAE4D5] text-[#161616] border-[#161616]/18'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>
                      {cloudList.length}/{MAX_SAVED_ANALYSES}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#F4F0E6] hover:bg-[#161616] border border-[#161616]/18 text-xs font-medium text-[#161616] hover:text-[#F4F0E6] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{tr('Log In', '登录', 'Connexion')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  className="px-3 sm:px-3.5 py-1.5 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/18 text-xs font-medium text-[#161616] inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{tr('Flip', '翻转棋盘', 'Inverser')}</span>
                </button>
              </div>
            </div>
          </header>

          <main className="relative flex-1 grid grid-cols-1 lg:grid-cols-12 items-start">
            {/* Subtle center book gutter on desktop */}
            <div className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-[58.333%] w-px bg-gradient-to-b from-transparent via-[#161616]/18 to-transparent z-10" />
            <div className="hidden lg:block pointer-events-none absolute top-0 bottom-0 left-[58.333%] -translate-x-1/2 w-8 bg-gradient-to-r from-transparent via-[#161616]/[0.045] to-transparent z-10" />

            {/* Left Page: Enlarged Board + Vertical Eval Bar & Eval Curve */}
            <div className="lg:col-span-7 px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
              <div className="w-full max-w-[min(100%,calc(100dvh-10rem))] mx-auto space-y-3.5">
                <div className="flex items-stretch gap-2.5">
                  {/* Vertical Eval Bar */}
                  <div
                    className="relative w-6 sm:w-7 shrink-0 rounded-xl overflow-hidden bg-[#161616] border border-[#161616]/80 flex flex-col"
                    title={`Eval: ${displayEvalText}`}
                  >
                    <div
                      className={`absolute left-0 right-0 bg-[#FAF8F2] transition-all duration-300 ease-out ${
                        orientation === 'w' ? 'bottom-0' : 'top-0'
                      }`}
                      style={{ height: `${Math.max(4, Math.min(96, displayWhitePct))}%` }}
                    />
                    <div className="relative z-10 flex-1 flex flex-col justify-between items-center py-1.5 pointer-events-none">
                      <span className="text-[9px] font-mono-tabular font-bold leading-none text-[#FAF8F2] mix-blend-difference">
                        {displayWhitePct < 50 ? displayEvalText : ''}
                      </span>
                      <span className="text-[9px] font-mono-tabular font-bold leading-none text-[#FAF8F2] mix-blend-difference">
                        {displayWhitePct >= 50 ? displayEvalText : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <MinimalChessBoard
                      fen={displayFen}
                      orientation={orientation}
                      interactive={false}
                      lastMove={displayLastMove}
                      onAttemptMove={() => false}
                    />
                  </div>
                </div>

                {/* Board Navigation Controls */}
                {analyzedMoves.length > 0 && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPly(-1)}
                      disabled={selectedPly <= -1}
                      className="p-2.5 rounded-full bg-[#FAF8F2] hover:bg-[#EAE4D5] border border-[#161616]/15 disabled:opacity-35 cursor-pointer"
                      aria-label="Start"
                    >
                      <ChevronsLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPly((p) => Math.max(-1, p - 1))}
                      disabled={selectedPly <= -1}
                      className="p-2.5 rounded-full bg-[#FAF8F2] hover:bg-[#EAE4D5] border border-[#161616]/15 disabled:opacity-35 cursor-pointer"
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
                      className="p-2.5 rounded-full bg-[#FAF8F2] hover:bg-[#EAE4D5] border border-[#161616]/15 disabled:opacity-35 cursor-pointer"
                      aria-label="Next move"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPly(analyzedMoves.length - 1)}
                      disabled={selectedPly >= analyzedMoves.length - 1}
                      className="p-2.5 rounded-full bg-[#FAF8F2] hover:bg-[#EAE4D5] border border-[#161616]/15 disabled:opacity-35 cursor-pointer"
                      aria-label="End"
                    >
                      <ChevronsRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Advantage / Eval Trend Chart (Click to jump) */}
                {analyzedMoves.length > 0 && (
                  <div className="rounded-2xl bg-[#FAF8F2] border border-[#161616]/14 p-3.5 sm:p-4 space-y-2 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.18)]">
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#64748B] px-1">
                      <span>{tr('Eval Curve', '局势走势', 'Courbe')}</span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                          ?! {ratingCounts.inaccuracy}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#F97316]" />
                          ? {ratingCounts.mistake}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-[#D93829]" />
                          ?? {ratingCounts.blunder}
                        </span>
                      </div>
                    </div>
                    <svg
                      viewBox={`0 0 ${chartW} ${chartH}`}
                      className="w-full h-24 rounded-xl bg-[#161616] cursor-pointer select-none"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = (e.clientX - rect.left) / rect.width;
                        const idx = Math.round(ratio * (chartPoints.length - 1));
                        const clamped = Math.max(0, Math.min(chartPoints.length - 1, idx));
                        setSelectedPly(chartPoints[clamped].ply);
                      }}
                    >
                      <defs>
                        <linearGradient id="sfWhiteArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FAF8F2" stopOpacity="0.95" />
                          <stop offset="100%" stopColor="#FAF8F2" stopOpacity="0.72" />
                        </linearGradient>
                      </defs>
                      {/* White advantage fill */}
                      <path d={areaPath} fill="url(#sfWhiteArea)" />
                      {/* 50% Equal midline */}
                      <line
                        x1={chartPadX}
                        y1={chartH / 2}
                        x2={chartW - chartPadX}
                        y2={chartH / 2}
                        stroke="#9CA3AF"
                        strokeWidth="1"
                        strokeDasharray="3 3"
                        opacity="0.65"
                      />
                      {/* Eval line */}
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#1E3A8A"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                      {/* Current ply vertical cursor */}
                      {selectedChartIdx >= 0 && selectedChartIdx < chartPoints.length && (
                        <line
                          x1={toChartX(selectedChartIdx)}
                          y1={chartPadY}
                          x2={toChartX(selectedChartIdx)}
                          y2={chartH - chartPadY}
                          stroke="#10B981"
                          strokeWidth="1.8"
                        />
                      )}
                      {/* Mistake / Blunder / Inaccuracy dots */}
                      {chartPoints.map((pt, i) => {
                        if (pt.rating === 'ok' || pt.rating === 'best') return null;
                        const dotColor =
                          pt.rating === 'blunder'
                            ? '#D93829'
                            : pt.rating === 'mistake'
                            ? '#F97316'
                            : '#F59E0B';
                        return (
                          <circle
                            key={pt.ply}
                            cx={toChartX(i)}
                            cy={toChartY(pt.pct)}
                            r={pt.ply === selectedPly ? 4.8 : 3.2}
                            fill={dotColor}
                            stroke="#FAF8F2"
                            strokeWidth="1"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              setSelectedPly(pt.ply);
                            }}
                          >
                            <title>{pt.label}</title>
                          </circle>
                        );
                      })}
                    </svg>
                  </div>
                )}

                {/* Selected Move Engine Recommendation & Eval */}
                {activeMove && (
                  <div className="rounded-2xl bg-[#FAF8F2] border border-[#161616]/14 p-4 sm:p-5 space-y-3 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.18)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-tabular text-sm font-bold text-[#161616]">
                          {activeMove.moveNumber}
                          {activeMove.color === 'w' ? '.' : '...'} {activeMove.san}
                        </span>
                        {activeMove.rating === 'blunder' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#D93829]/15 text-[#D93829] text-xs font-mono-tabular font-bold">
                            ?? {tr('Blunder', '漏着', 'Gaffe')}
                          </span>
                        )}
                        {activeMove.rating === 'mistake' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F97316]/15 text-[#C2410C] text-xs font-mono-tabular font-bold">
                            ? {tr('Mistake', '失误', 'Erreur')}
                          </span>
                        )}
                        {activeMove.rating === 'inaccuracy' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#92400E] text-xs font-mono-tabular font-bold">
                            ?! {tr('Inaccuracy', '不精确', 'Imprécision')}
                          </span>
                        )}
                        {activeMove.isExactMatch && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/20 text-[#065F46] text-xs font-medium">
                            {tr('Best Move', '最佳走法', 'Meilleur coup')}
                          </span>
                        )}
                      </div>

                      <span className="px-3 py-1 rounded-full bg-[#161616] text-[#F4F0E6] text-xs font-mono-tabular font-semibold">
                        Eval: {activeMove.evalText}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                      <span>
                        {tr('Engine Recommendation:', '引擎推荐走法：', 'Coup recommandé :')}{' '}
                        <strong className="font-mono-tabular text-[#161616]">
                          {activeMove.bestMoveSan || '—'}
                        </strong>
                      </span>
                      {activeMove.cpLoss > 0 && (
                        <span className="font-mono-tabular text-[#64748B]">
                          (-{(activeMove.cpLoss / 100).toFixed(2)})
                        </span>
                      )}
                    </div>

                    {activeMove.pvSan.length > 0 && (
                      <div className="text-xs font-mono-tabular text-[#64748B] bg-[#F4F0E6] border border-[#161616]/10 rounded-xl px-3.5 py-2">
                        PV: {activeMove.pvSan.join(' ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right Page: PGN Input, Depth Options, Accuracy & Move List */}
            <div className="lg:col-span-5 px-3 sm:px-6 lg:px-7 py-4 sm:py-6 space-y-5">
          {!engineStatus.ready &&
            !engineStatus.cachedInBrowser &&
            !engineStatus.error && (
              <div className="flex items-center justify-center py-2">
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

          {/* PGN Input Sheet */}
          <div className="rounded-2xl bg-[#FAF8F2] border-[2px] border-[#7DB87E] p-4 sm:p-5 space-y-3 shadow-[0_10px_24px_-14px_rgba(45,85,48,0.22)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono-tabular font-bold tracking-wider text-[#528C54]">
                PGN
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {user?.lichessUsername && (
                  <button
                    type="button"
                    onClick={handleOpenLichessImport}
                    className={`px-3 py-1 rounded-full text-[11px] font-medium border inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      lichessImportOpen
                        ? 'bg-[#0F766E] text-[#F4F0E6] border-[#0F766E]'
                        : 'bg-[#F4F0E6] hover:bg-[#0F766E]/12 text-[#0F766E] border-[#0F766E]/30'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    <span>
                      {tr('From Lichess', '导入 Lichess 对局', 'Depuis Lichess')}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPgnText(SAMPLE_PGN);
                    setParseError(null);
                  }}
                  className="px-3 py-1 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/14 text-[11px] font-medium text-[#161616] cursor-pointer transition-colors"
                >
                  {tr('Sample PGN', '填入示例棋谱', 'Exemple PGN')}
                </button>
                {pgnText && (
                  <button
                    type="button"
                    onClick={() => setPgnText('')}
                    className="px-3 py-1 rounded-full bg-[#F4F0E6] hover:bg-[#EAE4D5] border border-[#161616]/14 text-[11px] font-medium text-[#64748B] cursor-pointer transition-colors"
                  >
                    {tr('Clear', '清空', 'Effacer')}
                  </button>
                )}
              </div>
            </div>

            {lichessImportOpen && user?.lichessUsername && (
              <div className="rounded-xl bg-[#F4F0E6] border border-[#161616]/12 p-3 space-y-2 max-h-52 overflow-y-auto">
                <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#64748B] px-1">
                  <span>@{user.lichessUsername}</span>
                  <span>{lichessGames.length}</span>
                </div>
                {lichessGamesLoading ? (
                  <div className="py-4 flex justify-center">
                    <Loader2 className="w-4 h-4 animate-spin text-[#64748B]" />
                  </div>
                ) : lichessGamesError ? (
                  <div className="py-2 text-xs text-[#D93829] px-1">
                    {lichessGamesError}
                  </div>
                ) : lichessGames.length === 0 ? (
                  <div className="py-3 text-center text-xs text-[#64748B]">
                    {tr('No public games found.', '暂无公开对局记录。', 'Aucune partie trouvée.')}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {lichessGames.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectLichessGame(g)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-[#FAF8F2] hover:bg-[#161616] border border-[#161616]/10 text-[#161616] hover:text-[#F4F0E6] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="truncate">
                            {g.whiteName} vs {g.blackName}
                          </span>
                          <span className="font-mono-tabular text-[10px] opacity-70 shrink-0">
                            {g.speed}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular opacity-65 mt-0.5">
                          <span className="truncate">{g.opening || g.id}</span>
                          <span className="shrink-0">
                            {new Date(g.createdAt).toISOString().slice(0, 10)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <textarea
              value={pgnText}
              onChange={(e) => setPgnText(e.target.value)}
              rows={5}
              placeholder={tr(
                'Paste PGN here (e.g. 1. e4 e5 2. Nf3 Nc6 ...)',
                '在此粘贴或输入 PGN 棋谱（例如：1. e4 e5 2. Nf3 Nc6 ...）',
                'Collez votre PGN ici...'
              )}
              className="w-full resize-y bg-[#F4F0E6] focus:bg-[#EFE9DA] border border-[#161616]/12 rounded-xl p-3.5 text-xs font-mono-tabular text-[#161616] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#7DB87E]/40 transition-colors"
            />
          </div>

          {/* Analysis Options Toggle + Analyze Action */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShowOptions((s) => !s)}
                className={`px-4 py-2.5 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  showOptions
                    ? 'bg-[#0F172A] text-[#F4F7FB]'
                    : 'bg-[#F4F0E6] hover:bg-[#EAE4D5] text-[#0F172A]'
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
                  className="flex-1 py-2.5 px-6 rounded-full bg-[#D93829] hover:bg-[#B91C1C] text-[#F4F7FB] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
                  className="flex-1 py-2.5 px-6 rounded-full bg-[#0F172A] hover:bg-[#272A33] disabled:opacity-40 text-[#F4F7FB] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  <span>{tr('Analyze', '开始分析', 'Analyser')}</span>
                </button>
              )}
            </div>

            {showOptions && (
              <div className="rounded-3xl bg-[#F4F0E6] p-4 sm:p-5 space-y-3">
                <div className="text-xs font-mono-tabular text-[#64748B]">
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
                          ? 'bg-[#0F172A] text-[#F4F7FB]'
                          : 'bg-[#F4F7FB] text-[#0F172A] hover:bg-[#EAE4D5]'
                      }`}
                    >
                      Depth {d}
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1.5 ml-auto">
                    <span className="text-xs text-[#64748B]">
                      {tr('Custom:', '自定义:', 'Perso :')}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={depthInput}
                      onChange={(e) => handleDepthChange(e.target.value)}
                      className="w-16 px-2.5 py-1.5 rounded-full bg-[#F4F7FB] text-xs font-mono-tabular text-center text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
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

          {/* Cloud History Panel */}
          {cloudOpen && user && (
            <div className="rounded-3xl bg-[#F4F0E6] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F172A] inline-flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5" />
                  <span>
                    {tr('Saved Cloud Analyses', '我的云端分析记录', 'Analyses enregistrées')}
                  </span>
                </span>
                <span className="font-mono-tabular text-[#64748B]">
                  {cloudList.length} / {MAX_SAVED_ANALYSES}
                </span>
              </div>

              {cloudLoading && cloudList.length === 0 ? (
                <div className="py-4 flex justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-[#64748B]" />
                </div>
              ) : cloudList.length === 0 ? (
                <div className="py-3 text-center text-xs text-[#64748B]">
                  {tr('No saved analyses yet.', '暂无云端记录', 'Aucune analyse enregistrée.')}
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                  {cloudList.map((item) => {
                    const isActive = activeCloudId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl transition-colors ${
                          isActive
                            ? 'bg-[#0F172A] text-[#F4F7FB]'
                            : 'bg-[#F4F7FB] text-[#0F172A] hover:bg-[#EAE4D5]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleLoadFromCloud(item.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="text-xs font-semibold truncate">
                            {item.title}
                          </div>
                          <div
                            className={`text-[10px] font-mono-tabular mt-0.5 flex flex-wrap items-center gap-2 ${
                              isActive ? 'text-white/70' : 'text-[#64748B]'
                            }`}
                          >
                            <span>D{item.depth}</span>
                            <span>
                              W {item.white_accuracy}% / B {item.black_accuracy}%
                            </span>
                            <span>{item.created_at.slice(0, 10)}</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFromCloud(item.id)}
                          aria-label={tr('Delete', '删除', 'Supprimer')}
                          className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                            isActive
                              ? 'hover:bg-white/15 text-white/75 hover:text-white'
                              : 'hover:bg-[#D93829]/15 text-[#64748B] hover:text-[#D93829]'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* White & Black Accuracy */}
          {accuracy && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-3xl bg-[#F4F0E6] p-4 sm:p-5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-xs text-[#64748B]">
                      {tr('White Accuracy', '白方精确度', 'Précision Blancs')}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold text-[#0F172A]">
                      {accuracy.white}%
                    </div>
                  </div>
                  <span className="w-4 h-4 rounded-full bg-[#F4F7FB] ring-1 ring-[#0F172A]/20" />
                </div>

                <div className="rounded-3xl bg-[#0F172A] text-[#F4F7FB] p-4 sm:p-5 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <div className="text-xs text-[#F4F7FB]/65">
                      {tr('Black Accuracy', '黑方精确度', 'Précision Noirs')}
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold">
                      {accuracy.black}%
                    </div>
                  </div>
                  <span className="w-4 h-4 rounded-full bg-[#0F172A] ring-1 ring-[#F4F7FB]/40" />
                </div>
              </div>

              {/* Save full analysis to cloud */}
              <div className="rounded-2xl bg-[#F4F0E6] p-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  maxLength={120}
                  placeholder={tr('Title (e.g. White vs Black)', '记录标题（如 白方 vs 黑方）', 'Titre')}
                  className="flex-1 min-w-[140px] px-3 py-1.5 rounded-full bg-[#F4F7FB] text-xs text-[#0F172A] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
                />
                <button
                  type="button"
                  onClick={handleSaveToCloud}
                  disabled={cloudSaving}
                  className="px-4 py-1.5 rounded-full bg-[#0F172A] hover:bg-[#272A33] disabled:opacity-45 text-[#F4F7FB] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  {cloudSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {user
                      ? tr('Save to Cloud', '保存到云端', 'Sauvegarder')
                      : tr('Log in to Save', '登录后保存', 'Se connecter')}
                  </span>
                </button>
              </div>

              {cloudMessage && (
                <div
                  className={`rounded-2xl px-3.5 py-2 text-xs font-medium ${
                    cloudMessage.type === 'ok'
                      ? 'bg-[#10B981]/15 text-[#065F46]'
                      : 'bg-[#D93829]/10 text-[#D93829]'
                  }`}
                >
                  {cloudMessage.text}
                </div>
              )}
            </div>
          )}

          {/* Analyzed Move List */}
          {analyzedMoves.length > 0 && (
            <div className="rounded-3xl bg-[#F4F0E6] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                <span>
                  {tr(
                    'Click any move to inspect evaluation & best move',
                    '点击任意步数查看引擎推荐走法与 Eval 分数',
                    'Cliquez sur un coup pour voir l’évaluation'
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAnnotatedPgn}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F4F7FB] hover:bg-[#0F172A] text-[#0F172A] hover:text-[#F4F7FB] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {copiedPgn ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedPgn ? tr('Copied', '已复制', 'Copié') : tr('Copy PGN', '复制 PGN', 'Copier')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAnnotatedPgn}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#0F172A] hover:bg-[#272A33] text-[#F4F7FB] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>{tr('Export PGN', '导出 PGN', 'Exporter')}</span>
                  </button>
                </div>
              </div>

              <div className="max-h-[340px] overflow-y-auto grid grid-cols-2 gap-2 pr-1">
                {analyzedMoves.map((mv) => {
                  const isSelected = selectedPly === mv.plyIndex;
                  const badge = ratingSymbol(mv.rating);
                  return (
                    <button
                      key={mv.plyIndex}
                      type="button"
                      onClick={() => setSelectedPly(mv.plyIndex)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-mono-tabular transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#0F172A]'
                          : ''
                      } ${
                        mv.rating === 'best'
                          ? 'bg-[#10B981]/20 text-[#065F46] hover:bg-[#10B981]/30 font-semibold'
                          : mv.rating === 'blunder'
                          ? 'bg-[#F4F7FB] text-[#D93829] hover:bg-[#FEE2E2]/60 font-semibold'
                          : mv.rating === 'mistake'
                          ? 'bg-[#F4F7FB] text-[#C2410C] hover:bg-[#FFEDD5]/70 font-semibold'
                          : mv.rating === 'inaccuracy'
                          ? 'bg-[#F4F7FB] text-[#92400E] hover:bg-[#FEF3C7]/70 font-medium'
                          : 'bg-[#F4F7FB] text-[#0F172A] hover:bg-[#EAE4D5]'
                      }`}
                    >
                      <span className="truncate">
                        <span className="opacity-60 mr-1">
                          {mv.moveNumber}
                          {mv.color === 'w' ? '.' : '...'}
                        </span>
                        {mv.san}
                        {badge && (
                          <span className="ml-1 font-bold">
                            {badge}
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
      </div>
    </div>
  );
};
