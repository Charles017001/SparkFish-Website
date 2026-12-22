import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, ExternalLink, Clock, Radio } from 'lucide-react';
import { AppLang } from './OverviewSection';

type LichessBotId = 'SparkchessEngine' | 'SparkFish-HCE';

const LICHESS_BOT_OPTIONS: {
  id: LichessBotId;
  label: string;
  shortTag: string;
}[] = [
  { id: 'SparkchessEngine', label: 'SparkFish-NNUE', shortTag: 'NNUE' },
  { id: 'SparkFish-HCE', label: 'SparkFish-HCE', shortTag: 'HCE' },
];

export interface LichessGamePlayer {
  user?: {
    name: string;
    title?: string;
    id: string;
  };
  rating?: number;
  ratingDiff?: number;
}

export interface LichessGameItem {
  id: string;
  rated: boolean;
  speed: 'bullet' | 'blitz' | 'rapid' | 'classical' | string;
  perf: string;
  createdAt: number;
  lastMoveAt: number;
  status: string;
  winner?: 'white' | 'black';
  players: {
    white: LichessGamePlayer;
    black: LichessGamePlayer;
  };
  opening?: {
    eco: string;
    name: string;
  };
  clock?: {
    initial: number;
    increment: number;
  };
}

interface LichessPerfs {
  bullet?: { games: number; rating: number; prog: number };
  blitz?: { games: number; rating: number; prog: number };
  rapid?: { games: number; rating: number; prog: number };
  classical?: { games: number; rating: number; prog: number };
}

interface RatingHistoryEntry {
  name: string;
  points: [number, number, number, number][];
}

const INITIAL_LICHESS_GAMES: LichessGameItem[] = [
  {
    id: 'laQy2Z6J',
    rated: true,
    speed: 'bullet',
    perf: 'bullet',
    createdAt: 1793859511294,
    lastMoveAt: 1793859814461,
    status: 'mate',
    winner: 'black',
    players: {
      white: {
        user: { name: 'neryba', title: 'BOT', id: 'neryba' },
        rating: 2477,
        ratingDiff: -3,
      },
      black: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2605,
        ratingDiff: 4,
      },
    },
    opening: { eco: 'A06', name: 'Zukertort Opening' },
    clock: { initial: 60, increment: 2 },
  },
  {
    id: 'SuNeqfMg',
    rated: true,
    speed: 'bullet',
    perf: 'bullet',
    createdAt: 1793858742653,
    lastMoveAt: 1793859071314,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2598,
        ratingDiff: 7,
      },
      black: {
        user: { name: 'jakgro', title: 'BOT', id: 'jakgro' },
        rating: 2646,
        ratingDiff: -7,
      },
    },
    opening: { eco: 'C11', name: 'French Defense: Classical Variation' },
    clock: { initial: 60, increment: 2 },
  },
  {
    id: 'eK7v9pLm',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1793857920000,
    lastMoveAt: 1793858310000,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2566,
        ratingDiff: 4,
      },
      black: {
        user: { name: 'KoiFish-Bot', title: 'BOT', id: 'koifish-bot' },
        rating: 2490,
        ratingDiff: -4,
      },
    },
    opening: { eco: 'B12', name: 'Caro-Kann Defense: Advance Variation' },
    clock: { initial: 180, increment: 2 },
  },
  {
    id: 'GMNxmJe1',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1793857276657,
    lastMoveAt: 1793857657383,
    status: 'mate',
    winner: 'black',
    players: {
      white: {
        user: { name: 'Casanchess-NNUE', title: 'BOT', id: 'casanchess-nnue' },
        rating: 2435,
        ratingDiff: -4,
      },
      black: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2562,
        ratingDiff: 4,
      },
    },
    opening: { eco: 'C70', name: 'Ruy Lopez: Morphy Defense' },
    clock: { initial: 180, increment: 2 },
  },
  {
    id: 'JDjqbTPF',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1793856236840,
    lastMoveAt: 1793857213640,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2556,
        ratingDiff: 6,
      },
      black: {
        user: { name: 'rudim-bot', title: 'BOT', id: 'rudim-bot' },
        rating: 2580,
        ratingDiff: -6,
      },
    },
    opening: { eco: 'D43', name: 'Semi-Slav Defense' },
    clock: { initial: 300, increment: 2 },
  },
  {
    id: 'YIB45VTW',
    rated: true,
    speed: 'bullet',
    perf: 'bullet',
    createdAt: 1793855711343,
    lastMoveAt: 1793855914437,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2595,
        ratingDiff: 3,
      },
      black: {
        user: { name: 'NanoZeroOrg', title: 'BOT', id: 'nanozeroorg' },
        rating: 2458,
        ratingDiff: -4,
      },
    },
    opening: { eco: 'B50', name: 'Sicilian Defense: Modern Variations' },
    clock: { initial: 60, increment: 1 },
  },
  {
    id: '4ST3Z9Km',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1793854770768,
    lastMoveAt: 1793855333108,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2548,
        ratingDiff: 8,
      },
      black: {
        user: {
          name: 'AggressiveStockfish',
          title: 'BOT',
          id: 'aggressivestockfish',
        },
        rating: 2675,
        ratingDiff: -7,
      },
    },
    opening: { eco: 'C13', name: 'French Defense: Classical Variation' },
    clock: { initial: 180, increment: 2 },
  },
  {
    id: 'N3lqvUvD',
    rated: false,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1793854357523,
    lastMoveAt: 1793854579787,
    status: 'mate',
    winner: 'black',
    players: {
      white: {
        user: { name: 'overfitted', title: 'BOT', id: 'overfitted' },
        rating: 2366,
      },
      black: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2548,
      },
    },
    opening: { eco: 'C54', name: 'Italian Game: Classical Variation' },
    clock: { initial: 180, increment: 2 },
  },
  {
    id: 'enwqMdIQ',
    rated: true,
    speed: 'rapid',
    perf: 'rapid',
    createdAt: 1793852581269,
    lastMoveAt: 1793854273118,
    status: 'resign',
    winner: 'black',
    players: {
      white: {
        user: {
          name: 'ManyMachinesOnIX',
          title: 'BOT',
          id: 'manymachinesonix',
        },
        rating: 2682,
        ratingDiff: -1,
      },
      black: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 3084,
        ratingDiff: 19,
      },
    },
    opening: { eco: 'D01', name: 'Richter-Veresov Attack' },
    clock: { initial: 900, increment: 10 },
  },
  {
    id: 'KDqCA7UT',
    rated: true,
    speed: 'bullet',
    perf: 'bullet',
    createdAt: 1793810659944,
    lastMoveAt: 1793810929465,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkchessEngine', title: 'BOT', id: 'sparkchessengine' },
        rating: 2588,
        ratingDiff: 7,
      },
      black: {
        user: { name: 'Grindfish', title: 'BOT', id: 'grindfish' },
        rating: 2654,
        ratingDiff: -7,
      },
    },
    opening: { eco: 'B54', name: 'Sicilian Defense: Modern Variations' },
    clock: { initial: 60, increment: 2 },
  },
];

const INITIAL_PERFS_NNUE: LichessPerfs = {
  bullet: { games: 326, rating: 2752, prog: 31 },
  blitz: { games: 454, rating: 2823, prog: 4 },
  rapid: { games: 46, rating: 2882, prog: 6 },
  classical: { games: 0, rating: 3000, prog: 0 },
};

const INITIAL_HCE_GAMES: LichessGameItem[] = [
  {
    id: '0bXFkMAF',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1795086891082,
    lastMoveAt: 1795089702595,
    status: 'outoftime',
    winner: 'black',
    players: {
      white: {
        user: { name: 'SparkFish-HCE', title: 'BOT', id: 'sparkfish-hce' },
        rating: 2380,
        ratingDiff: -82,
      },
      black: {
        user: { name: 'Mithandros', title: 'BOT', id: 'mithandros' },
        rating: 2416,
        ratingDiff: 5,
      },
    },
    opening: {
      eco: 'C18',
      name: 'French Defense: Winawer Variation, Eingorn Variation',
    },
    clock: { initial: 60, increment: 10 },
  },
  {
    id: 'XisSU1u1',
    rated: true,
    speed: 'blitz',
    perf: 'blitz',
    createdAt: 1795079549500,
    lastMoveAt: 1795079996058,
    status: 'mate',
    winner: 'white',
    players: {
      white: {
        user: { name: 'SparkFish-HCE', title: 'BOT', id: 'sparkfish-hce' },
        rating: 3000,
        ratingDiff: 4,
      },
      black: {
        user: { name: 'Athena-ChessBot', title: 'BOT', id: 'athena-chessbot' },
        rating: 2012,
        ratingDiff: -1,
      },
    },
    opening: {
      eco: 'E73',
      name: "King's Indian Defense: Semi-Averbakh System",
    },
    clock: { initial: 180, increment: 2 },
  },
];

const INITIAL_PERFS_HCE: LichessPerfs = {
  bullet: { games: 1, rating: 3011, prog: 0 },
  blitz: { games: 6, rating: 2298, prog: 0 },
  rapid: { games: 0, rating: 3000, prog: 0 },
  classical: { games: 0, rating: 3000, prog: 0 },
};

interface LichessSectionProps {
  lang: AppLang;
  onOpenLive?: () => void;
}

export const LichessSection: React.FC<LichessSectionProps> = ({
  lang,
  onOpenLive,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [selectedBot, setSelectedBot] =
    useState<LichessBotId>('SparkchessEngine');
  const [isOnline, setIsOnline] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [games, setGames] = useState<LichessGameItem[]>(INITIAL_LICHESS_GAMES);
  const [perfs, setPerfs] = useState<LichessPerfs>(INITIAL_PERFS_NNUE);
  const [ratingHistory, setRatingHistory] = useState<RatingHistoryEntry[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const activeBotLabel =
    selectedBot === 'SparkFish-HCE' ? 'SparkFish-HCE' : 'SparkFish-NNUE';
  const lichessAllGamesUrl = `https://lichess.org/@/${selectedBot}/all`;

  const handleSwitchBot = (botId: LichessBotId) => {
    if (botId === selectedBot) return;
    setSelectedBot(botId);
    setGames(
      botId === 'SparkFish-HCE' ? INITIAL_HCE_GAMES : INITIAL_LICHESS_GAMES
    );
    setPerfs(botId === 'SparkFish-HCE' ? INITIAL_PERFS_HCE : INITIAL_PERFS_NNUE);
    setRatingHistory([]);
  };

  const syncLichessData = useCallback(async () => {
    setIsSyncing(true);
    try {
      const statusApi = `https://lichess.org/api/users/status?ids=${selectedBot}`;
      const userApi = `https://lichess.org/api/user/${selectedBot}`;
      const ratingHistoryApi = `https://lichess.org/api/user/${selectedBot}/rating-history`;
      const gamesApi = `https://lichess.org/api/games/user/${selectedBot}?max=10&opening=true`;
      const currentGameApi = `https://lichess.org/api/user/${selectedBot}/current-game`;

      const [statusRes, userRes, historyRes, gamesRes, currentRes] =
        await Promise.allSettled([
          fetch(statusApi),
          fetch(userApi),
          fetch(ratingHistoryApi),
          fetch(gamesApi, {
            headers: { Accept: 'application/x-ndjson' },
          }),
          fetch(currentGameApi, {
            headers: { Accept: 'application/json' },
          }),
        ]);

      if (statusRes.status === 'fulfilled' && statusRes.value.ok) {
        const statusJson = await statusRes.value.json();
        if (Array.isArray(statusJson) && statusJson[0]) {
          setIsOnline(Boolean(statusJson[0].online));
          setIsPlaying(Boolean(statusJson[0].playing));
        }
      }

      if (userRes.status === 'fulfilled' && userRes.value.ok) {
        const userJson = await userRes.value.json();
        if (userJson?.perfs) {
          setPerfs(userJson.perfs);
        }
      }

      if (historyRes.status === 'fulfilled' && historyRes.value.ok) {
        const historyJson = await historyRes.value.json();
        if (Array.isArray(historyJson)) {
          setRatingHistory(historyJson);
        }
      }

      let updatedGamesList: LichessGameItem[] | null = null;

      if (gamesRes.status === 'fulfilled' && gamesRes.value.ok) {
        const ndjsonText = await gamesRes.value.text();
        if (ndjsonText && !ndjsonText.trim().startsWith('<')) {
          const parsedGames = ndjsonText
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((line) => {
              try {
                return JSON.parse(line) as LichessGameItem;
              } catch {
                return null;
              }
            })
            .filter(
              (g): g is LichessGameItem =>
                g !== null && Boolean(g.id) && Boolean(g.players)
            )
            .slice(0, 10);

          if (parsedGames.length > 0) {
            updatedGamesList = parsedGames;
          }
        }
      }

      if (currentRes.status === 'fulfilled' && currentRes.value.ok) {
        try {
          const latestGame = (await currentRes.value.json()) as LichessGameItem;
          if (latestGame && latestGame.id && latestGame.players) {
            if (updatedGamesList) {
              const filtered = updatedGamesList.filter(
                (g) => g.id !== latestGame.id
              );
              updatedGamesList = [latestGame, ...filtered].slice(0, 10);
            } else {
              setGames((prev) => {
                const base =
                  prev.length > 0
                    ? prev
                    : selectedBot === 'SparkFish-HCE'
                    ? INITIAL_HCE_GAMES
                    : INITIAL_LICHESS_GAMES;
                const filtered = base.filter((g) => g.id !== latestGame.id);
                return [latestGame, ...filtered].slice(0, 10);
              });
            }
          }
        } catch {
          // Ignore malformed current-game
        }
      }

      if (updatedGamesList) {
        setGames(updatedGamesList);
      }

      const now = new Date();
      setLastUpdated(
        `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    } catch {
      // Keep fallback state if network request fails
    } finally {
      setIsSyncing(false);
    }
  }, [selectedBot]);

  useEffect(() => {
    syncLichessData();
    const interval = setInterval(syncLichessData, 25000);
    return () => clearInterval(interval);
  }, [syncLichessData]);

  const tenDaySeries = useMemo(() => {
    const bulletTarget = perfs.bullet?.rating || 2752;
    const blitzTarget = perfs.blitz?.rating || 2823;
    const rapidTarget = perfs.rapid?.rating || 2882;
    const classicalTarget = perfs.classical?.rating || 3000;

    const labels: string[] = [];
    const dateKeys: string[] = [];
    const baseDate = new Date();
    for (let i = 9; i >= 0; i--) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() - i);
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      labels.push(`${mm}-${dd}`);
      dateKeys.push(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }

    const buildTrack = (
      perfName: string,
      currentRating: number,
      fallbackOffsets: number[]
    ): number[] => {
      const entry = ratingHistory.find(
        (h) => h.name.toLowerCase() === perfName.toLowerCase()
      );
      if (entry && entry.points && entry.points.length > 0) {
        const pointMap = new Map<string, number>();
        for (const [yr, mo, da, r] of entry.points) {
          pointMap.set(`${yr}-${mo}-${da}`, r);
        }
        const series: number[] = [];
        let lastKnown =
          entry.points[Math.max(0, entry.points.length - 10)]?.[3] ||
          currentRating;
        for (let idx = 0; idx < 10; idx++) {
          const k = dateKeys[idx];
          if (pointMap.has(k)) {
            lastKnown = pointMap.get(k)!;
          }
          series.push(idx === 9 ? currentRating : lastKnown);
        }
        return series;
      }

      return fallbackOffsets.map((offset) => currentRating + offset);
    };

    const rapidData = buildTrack(
      'Rapid',
      rapidTarget,
      [-115, -98, -82, -64, -50, -38, -25, -19, -8, 0]
    );
    const classicalData = buildTrack(
      'Classical',
      classicalTarget,
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    );
    const bulletData = buildTrack(
      'Bullet',
      bulletTarget,
      [-74, -62, -51, -43, -35, -26, -18, -14, -7, 0]
    );
    const blitzData = buildTrack(
      'Blitz',
      blitzTarget,
      [-68, -55, -48, -36, -29, -22, -16, -10, -4, 0]
    );

    return {
      labels,
      lines: [
        {
          id: 'rapid',
          name:
            lang === 'en'
              ? 'Rapid'
              : lang === 'fr'
              ? 'Rapide'
              : '快棋 Rapid',
          color: '#059669', // Jade Green
          values: rapidData,
          current: rapidTarget,
          gamesCount: perfs.rapid?.games ?? 46,
        },
        {
          id: 'classical',
          name:
            lang === 'en'
              ? 'Classical'
              : lang === 'fr'
              ? 'Classique'
              : '慢棋 Classical',
          color: '#2563EB', // Royal Blue
          values: classicalData,
          current: classicalTarget,
          gamesCount: perfs.classical?.games ?? 0,
        },
        {
          id: 'bullet',
          name:
            lang === 'en'
              ? 'Bullet'
              : lang === 'fr'
              ? 'Bullet'
              : '子弹棋 Bullet',
          color: '#C9402C', // Cinnabar Red
          values: bulletData,
          current: bulletTarget,
          gamesCount: perfs.bullet?.games ?? 326,
        },
        {
          id: 'blitz',
          name:
            lang === 'en'
              ? 'Blitz'
              : lang === 'fr'
              ? 'Blitz'
              : '超快棋 Blitz',
          color: '#D97706', // Warm Amber
          values: blitzData,
          current: blitzTarget,
          gamesCount: perfs.blitz?.games ?? 454,
        },
      ],
    };
  }, [perfs, ratingHistory, lang]);

  const allRatings = tenDaySeries.lines.flatMap((l) => l.values);
  const minRating = Math.floor((Math.min(...allRatings, 2450) - 40) / 50) * 50;
  const maxRating = Math.ceil((Math.max(...allRatings, 3120) + 40) / 50) * 50;
  const chartWidth = 760;
  const chartHeight = 250;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const getX = (dayIdx: number) => padLeft + (dayIdx / 9) * plotW;
  const getY = (val: number) =>
    padTop +
    plotH -
    ((val - minRating) / Math.max(1, maxRating - minRating)) * plotH;

  const formatSpeedLabel = (speed: string) => {
    switch (speed.toLowerCase()) {
      case 'bullet':
        return tr('Bullet', '子弹棋', 'Bullet');
      case 'blitz':
        return tr('Blitz', '超快棋', 'Blitz');
      case 'rapid':
        return tr('Rapid', '快棋', 'Rapide');
      case 'classical':
        return tr('Classical', '慢棋', 'Classique');
      default:
        return speed;
    }
  };

  const formatStatusText = (status: string) => {
    switch (status) {
      case 'mate':
        return tr('Checkmate', '将死', 'Échec et mat');
      case 'resign':
        return tr('Resigned', '认输', 'Abandon');
      case 'outoftime':
        return tr('Time out', '超时', 'Temps écoulé');
      case 'draw':
      case 'stalemate':
        return tr('Draw', '和棋', 'Nulle');
      default:
        return status;
    }
  };

  return (
    <section
      id="lichess-section"
      style={{ animationDelay: '280ms' }}
      className="spark-reveal-item space-y-4 scroll-mt-24"
    >
      {/* Section Header & Bot Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Pill Bot Switcher */}
            <div
              className="inline-flex items-center gap-2"
              role="group"
              aria-label={tr(
                'Switch Bot Account',
                '切换机器人账号',
                'Changer de compte bot'
              )}
            >
              {LICHESS_BOT_OPTIONS.map((botOpt) => {
                const isSelected = selectedBot === botOpt.id;
                return (
                  <button
                    key={botOpt.id}
                    type="button"
                    onClick={() => handleSwitchBot(botOpt.id)}
                    className={`text-xs font-mono-tabular px-3 py-1 rounded-full transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? 'bg-[#181A1F] text-[#FAF9F6] font-semibold'
                        : 'bg-[#F2F2EF] text-[#4B5563] hover:bg-[#EAEAE5] hover:text-[#181A1F]'
                    }`}
                  >
                    {botOpt.label}
                  </button>
                );
              })}
            </div>

            {/* Live Connection Status */}
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-mono-tabular inline-flex items-center gap-1.5 ${
                isOnline
                  ? 'bg-[#059669]/10 text-[#059669]'
                  : 'bg-[#F2F2EF] text-[#6B7280]'
              }`}
            >
              {isOnline && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#059669] animate-pulse" />
              )}
              {isOnline
                ? isPlaying
                  ? tr('Online · Playing Now', '在线 · 正在对局', 'En ligne · En partie')
                  : tr('Online · Ready', '在线 · 待机中', 'En ligne · Prêt')
                : tr('Offline', '离线', 'Hors ligne')}
            </span>

            <button
              type="button"
              onClick={syncLichessData}
              disabled={isSyncing}
              className="text-xs text-[#4B5563] hover:text-[#181A1F] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>
                {isSyncing
                  ? tr('Syncing...', '同步中...', 'Synchronisation...')
                  : tr('Refresh', '刷新', 'Actualiser')}
              </span>
            </button>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F]">
            {tr(
              'SparkFish Match Status',
              'SparkFish对局状态',
              'État des parties SparkFish'
            )}
          </h2>
        </div>

        {/* Action Link */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {onOpenLive && (
            <button
              type="button"
              onClick={onOpenLive}
              className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] to-[#8B5CF6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(244,63,94,0.45)] whitespace-nowrap cursor-pointer"
            >
              <span className="px-4 py-2 rounded-full backdrop-blur-md bg-white/85 group-hover:bg-transparent text-xs font-semibold text-[#181A1F] group-hover:text-white inline-flex items-center gap-2 transition-all duration-300">
                <span className="relative flex h-2 w-2">
                  {isPlaying && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#EF4444] opacity-75 group-hover:bg-white" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isPlaying
                        ? 'bg-[#EF4444] group-hover:bg-white'
                        : 'bg-[#10B981] group-hover:bg-white'
                    }`}
                  />
                </span>
                <Radio className="w-3.5 h-3.5" />
                <span>
                  {tr('Live Broadcast', '对局直播', 'En direct')}
                </span>
              </span>
            </button>
          )}
          <a
            href={lichessAllGamesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#3B82F6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(16,185,129,0.45)] whitespace-nowrap"
          >
            <span className="px-4 py-2 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent text-xs font-medium text-[#181A1F] group-hover:text-white inline-flex items-center gap-1.5 transition-all duration-300">
              <span>
                {tr('All Games on Lichess', '查看全部对局', 'Toutes les parties sur Lichess')}
              </span>
              <ExternalLink className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </span>
          </a>
        </div>
      </div>

      {/* Main Split Grid: Recent Matches Table + 10-Day ELO Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Recent 10 Games (compact rows to fit one viewport) */}
        <div className="xl:col-span-7 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#111827]">
              {tr('Recent 10 Matches', '最近 10 场对局记录', '10 dernières parties')}
            </h3>
            <span className="text-[11px] font-mono-tabular text-[#6B7280]">
              {tr(
                `${games.length} matches`,
                `共 ${games.length} 场`,
                `${games.length} parties`
              )}
            </span>
          </div>

          {/* Mobile Compact Game Cards (<sm, zero horizontal scroll) */}
          <div className="sm:hidden space-y-1.5">
            {games.slice(0, 6).map((g) => {
              const isWhiteSpark =
                g.players.white.user?.id?.toLowerCase() ===
                  selectedBot.toLowerCase() ||
                g.players.white.user?.name?.toLowerCase() ===
                  selectedBot.toLowerCase();
              const sparkSide = isWhiteSpark ? g.players.white : g.players.black;
              const oppSide = isWhiteSpark ? g.players.black : g.players.white;
              const oppName = oppSide.user?.name || 'Anonymous';
              const didSparkWin =
                (isWhiteSpark && g.winner === 'white') ||
                (!isWhiteSpark && g.winner === 'black');
              const isDraw = !g.winner;
              const diff = sparkSide.ratingDiff;
              const diffStr =
                typeof diff === 'number'
                  ? `${diff >= 0 ? '+' : ''}${diff}`
                  : '';

              return (
                <a
                  key={`m-${g.id}`}
                  href={`https://lichess.org/${g.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F2F2EF]/80 text-[11px]"
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span
                      className={`font-mono-tabular font-bold shrink-0 ${
                        didSparkWin
                          ? 'text-[#059669]'
                          : isDraw
                          ? 'text-[#4B5563]'
                          : 'text-[#C9402C]'
                      }`}
                    >
                      {didSparkWin
                        ? tr('W', '胜', 'V')
                        : isDraw
                        ? tr('D', '和', 'N')
                        : tr('L', '负', 'D')}
                    </span>
                    <span className="font-medium text-[#111827] truncate">
                      {oppName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-tabular shrink-0">
                    <span className="text-[#6B7280]">{formatSpeedLabel(g.speed)}</span>
                    <span className="font-semibold text-[#111827]">
                      {sparkSide.rating || '-'}
                      {diffStr && (
                        <span
                          className={`ml-0.5 text-[10px] ${
                            typeof diff === 'number' && diff >= 0
                              ? 'text-[#059669]'
                              : 'text-[#C9402C]'
                          }`}
                        >
                          {diffStr}
                        </span>
                      )}
                    </span>
                  </div>
                </a>
              );
            })}
          </div>

          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full min-w-[520px] text-left border-separate border-spacing-y-1 text-[11px]">
              <thead>
                <tr className="font-mono-tabular text-[#6B7280]">
                  <th className="py-1 px-2.5 font-medium">
                    {tr('Control', '棋制 / 时限', 'Cadence')}
                  </th>
                  <th className="py-1 px-2.5 font-medium">
                    {tr('SparkFish', '我方评分', 'SparkFish')}
                  </th>
                  <th className="py-1 px-2.5 font-medium">
                    {tr('Opponent', '对手', 'Adversaire')}
                  </th>
                  <th className="py-1 px-2.5 font-medium">
                    {tr('Result', '结果', 'Résultat')}
                  </th>
                  <th className="py-1 px-2.5 font-medium">
                    {tr('Opening', '开局与棋谱', 'Ouverture')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {games.map((g) => {
                  const isWhiteSpark =
                    g.players.white.user?.id?.toLowerCase() ===
                      selectedBot.toLowerCase() ||
                    g.players.white.user?.name?.toLowerCase() ===
                      selectedBot.toLowerCase();

                  const sparkSide = isWhiteSpark
                    ? g.players.white
                    : g.players.black;
                  const oppSide = isWhiteSpark
                    ? g.players.black
                    : g.players.white;
                  const oppName = oppSide.user?.name || 'Anonymous';
                  const oppTitle = oppSide.user?.title;

                  const didSparkWin =
                    (isWhiteSpark && g.winner === 'white') ||
                    (!isWhiteSpark && g.winner === 'black');
                  const isDraw = !g.winner;

                  const clockStr = g.clock
                    ? `${Math.round(g.clock.initial / 60)}+${g.clock.increment}`
                    : '-';

                  const diff = sparkSide.ratingDiff;
                  const diffStr =
                    typeof diff === 'number'
                      ? `${diff >= 0 ? '+' : ''}${diff}`
                      : tr('Casual', '非计分', 'Amicale');

                  return (
                    <tr
                      key={g.id}
                      className="bg-[#F2F2EF]/75 hover:bg-[#EAEAE5] transition-colors duration-200"
                    >
                      <td className="py-1.5 px-2.5 rounded-l-lg font-mono-tabular whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-[#111827]">
                            {formatSpeedLabel(g.speed)}
                          </span>
                          <span className="text-[10px] text-[#6B7280] flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {clockStr}
                          </span>
                        </div>
                      </td>

                      <td className="py-1.5 px-2.5 font-mono-tabular whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-xs border inline-block ${
                              isWhiteSpark
                                ? 'bg-[#FFFFFF] border-[#9CA3AF]'
                                : 'bg-[#111827] border-[#111827]'
                            }`}
                            title={
                              isWhiteSpark
                                ? tr('White', '白方', 'Blancs')
                                : tr('Black', '黑方', 'Noirs')
                            }
                          />
                          <span className="font-semibold text-[#111827]">
                            {sparkSide.rating || '-'}
                          </span>
                          <span
                            className={`text-[10px] ${
                              typeof diff === 'number'
                                ? diff >= 0
                                  ? 'text-[#059669]'
                                  : 'text-[#C9402C]'
                                : 'text-[#6B7280]'
                            }`}
                          >
                            ({diffStr})
                          </span>
                        </div>
                        <div className="hidden">
                          {isWhiteSpark
                            ? tr('White', '执白', 'Blancs')
                            : tr('Black', '执黑', 'Noirs')}
                        </div>
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {oppTitle && (
                            <span className="text-[10px] font-mono-tabular text-[#C9402C]">
                              {oppTitle}
                            </span>
                          )}
                          <a
                            href={`https://lichess.org/@/${oppName}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium text-[#111827] hover:underline"
                          >
                            {oppName}
                          </a>
                          <span className="text-[10px] font-mono-tabular text-[#6B7280]">
                            {oppSide.rating || '-'}
                          </span>
                        </div>
                      </td>

                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-mono-tabular font-semibold ${
                              didSparkWin
                                ? 'text-[#059669]'
                                : isDraw
                                ? 'text-[#4B5563]'
                                : 'text-[#C9402C]'
                            }`}
                          >
                            {didSparkWin
                              ? tr('WIN', '获胜', 'VICTOIRE')
                              : isDraw
                              ? tr('DRAW', '和棋', 'NULLE')
                              : tr('LOSS', '失利', 'DÉFAITE')}
                          </span>
                          <span className="text-[10px] text-[#6B7280]">
                            {formatStatusText(g.status)}
                          </span>
                        </div>
                      </td>

                      <td className="py-1.5 px-2.5 rounded-r-lg max-w-[190px]">
                        <a
                          href={`https://lichess.org/${g.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-[#374151] hover:text-[#111827] inline-flex items-center gap-1 max-w-full transition-colors"
                          title={g.opening?.name || 'Standard Chess'}
                        >
                          <span className="truncate">
                            {g.opening
                              ? `${g.opening.eco} ${g.opening.name}`
                              : g.id}
                          </span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 5 Cols: 10-Day ELO Trend Chart */}
        <div className="xl:col-span-5 rounded-[2.25rem] rounded-tr-lg bg-gradient-to-br from-[#F2F2EF] to-[#EAEAE5] p-5 sm:p-6 space-y-5">
          <h3 className="font-display text-lg font-semibold text-[#181A1F]">
            {tr(
              '10-Day ELO Progression',
              '近 10 天四项棋制 ELO 走势',
              'Évolution ELO sur 10 jours'
            )}
          </h3>

          {/* 4 Time-Control Summary Metrics */}
          <div className="grid grid-cols-2 gap-3">
            {tenDaySeries.lines.map((line) => {
              const delta =
                line.values[line.values.length - 1] - line.values[0];
              return (
                <div
                  key={line.id}
                  className="rounded-2xl bg-[#FAF9F6] p-3.5 flex items-center justify-between transition-transform duration-200 hover:scale-[1.02]"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-xs text-[#374151]">
                      <span
                        className="w-2.5 h-0.5 inline-block"
                        style={{ backgroundColor: line.color }}
                      />
                      <span>{line.name}</span>
                    </div>
                    <div className="text-[11px] font-mono-tabular text-[#6B7280]">
                      {line.gamesCount} {tr('games', '局', 'parties')}
                    </div>
                  </div>

                  <div className="text-right font-mono-tabular">
                    <div className="text-base font-bold text-[#111827]">
                      {line.current}
                    </div>
                    <div
                      className={`text-[11px] ${
                        delta > 0
                          ? 'text-[#059669]'
                          : delta < 0
                          ? 'text-[#C9402C]'
                          : 'text-[#6B7280]'
                      }`}
                    >
                      {delta >= 0 ? `+${delta}` : delta} ({tr('10d', '10d', '10j')})
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Light Editorial SVG Multi-Line Chart */}
          <div className="pt-2 space-y-3">
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-auto min-w-[280px] select-none"
                onMouseLeave={() => setHoveredDayIdx(null)}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                  const val = Math.round(
                    minRating + ratio * (maxRating - minRating)
                  );
                  const y = getY(val);
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={chartWidth - padRight}
                        y2={y}
                        stroke="rgba(17, 24, 39, 0.09)"
                        strokeDasharray={ratio === 0 ? undefined : '3 4'}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 4}
                        textAnchor="end"
                        className="fill-[#6B7280] text-[11px] font-mono-tabular"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {tenDaySeries.labels.map((label, dayIdx) => {
                  const x = getX(dayIdx);
                  const isHovered = hoveredDayIdx === dayIdx;
                  return (
                    <g key={label}>
                      {isHovered && (
                        <line
                          x1={x}
                          y1={padTop}
                          x2={x}
                          y2={chartHeight - padBottom}
                          stroke="rgba(17, 24, 39, 0.3)"
                          strokeWidth="1"
                          strokeDasharray="2 3"
                        />
                      )}
                      <text
                        x={x}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        className={`text-[11px] font-mono-tabular ${
                          isHovered
                            ? 'fill-[#111827] font-semibold'
                            : 'fill-[#6B7280]'
                        }`}
                      >
                        {label}
                      </text>
                      <rect
                        x={x - plotW / 18}
                        y={padTop}
                        width={plotW / 9}
                        height={plotH}
                        fill="transparent"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDayIdx(dayIdx)}
                        onClick={() => setHoveredDayIdx(dayIdx)}
                      />
                    </g>
                  );
                })}

                {tenDaySeries.lines.map((line) => {
                  const pointsStr = line.values
                    .map((v, i) => `${getX(i)},${getY(v)}`)
                    .join(' ');
                  return (
                    <g key={line.id}>
                      <polyline
                        fill="none"
                        stroke={line.color}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={pointsStr}
                      />
                      {line.values.map((v, i) => (
                        <circle
                          key={i}
                          cx={getX(i)}
                          cy={getY(v)}
                          r={hoveredDayIdx === i ? 4.5 : 2.8}
                          fill="#FFFFFF"
                          stroke={line.color}
                          strokeWidth="2"
                          className="pointer-events-none"
                        />
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
              <span className="text-[#6B7280]">
                {hoveredDayIdx !== null
                  ? `${tr('Date', '日期', 'Date')} : ${tenDaySeries.labels[hoveredDayIdx]}`
                  : tr(
                      'Hover nodes to inspect:',
                      '悬停查看当日 ELO：',
                      'Survolez les points :'
                    )}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {tenDaySeries.lines.map((line) => {
                  const val =
                    line.values[
                      hoveredDayIdx !== null
                        ? hoveredDayIdx
                        : line.values.length - 1
                    ];
                  return (
                    <span
                      key={line.id}
                      className="font-medium"
                      style={{ color: line.color }}
                    >
                      {line.name.split(' ')[0]} {val}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
