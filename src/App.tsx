/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { OverviewSection, AppLang } from './components/OverviewSection';
import { LichessSection } from './components/LichessSection';
import {
  DownloadSection,
  GitHubReleaseItem,
} from './components/DownloadSection';
import { NnueNeuralBackground } from './components/NnueNeuralBackground';
import { CrayonDownloadButton } from './components/CrayonDownloadButton';
import { CloudPlayView } from './components/CloudPlayView';
import { PgnAnalysisView } from './components/PgnAnalysisView';
import { LichessLiveView } from './components/LichessLiveView';
import { HistoryCanvasView } from './components/HistoryCanvasView';
import { PuzzleView } from './components/PuzzleView';
import { AuthModal } from './components/AuthModal';
import { User, LogOut, Link2, Unlink, ExternalLink, ChevronDown as ChevronDownIcon } from 'lucide-react';
import { supabase } from './utils/supabaseClient';
import {
  UserProfile,
  getCurrentUserProfile,
  signOutAccount,
  linkLichessAccount,
  unlinkLichessAccount,
} from './utils/cloudAnalyses';
import {
  startLichessOAuth,
  hasLichessOAuthCallback,
  exchangeLichessOAuthCallback,
  clearLichessAccessToken,
} from './utils/lichessOAuth';

const GITHUB_API_RELEASES_URL =
  'https://api.github.com/repos/Charles017001/SparkFish/releases';
const GITHUB_API_LATEST_RELEASE_URL =
  'https://api.github.com/repos/Charles017001/SparkFish/releases/latest';
const RELEASES_CACHE_KEY = 'sparkfish_github_releases_cache_v4';
const RELEASES_CACHE_TTL_MS = 10 * 60 * 1000;
const RELEASES_SNAPSHOT_URL = `${import.meta.env.BASE_URL}releases.json`;

const INITIAL_RELEASES: GitHubReleaseItem[] = [
  {
    id: 451209801,
    tag_name: '4.1-Alpha',
    name: 'SparkFish 4.1 Alpha',
    prerelease: false,
    published_at: '2026-12-25T00:00:00Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/4.1-Alpha',
    body: `SparkFish 4.1 Alpha release.`,
    assets: [],
  },
  {
    id: 448912340,
    tag_name: '3.2.1',
    name: 'Spark 3.2.1',
    prerelease: false,
    published_at: '2026-11-14T17:32:54Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/3.2.1',
    body: `📖 Release Note
✨ Introduce SPSA Tune to improve Engine performance.
✨ Introduce PGO Build for AVX2 and Generic version. Get +12.5% NPS in benchmark.
✨ Updated NNUE file, introducing more data, expected more precise eval.

📖 更新日志
✨ 为引擎引入了SPSA（同步扰动随机逼近）调优，提升了引擎的实战表现。
✨ 为AVX2指令集和Generic版本添加了PGO（配置文件引导优化）编译。由于本地硬件原因，暂时不支持AVX512的PGO版本。在测试中对比旧版本取得了显著的NPS速度提升，提升幅度为12.5%
✨ 更新了nnue权重文件版本。训练轮次更多，局面数为5x左右。预计表现为更加优秀的评估精确度

🚀 Improvements/提升幅度：+25.2 Elo
🥇 Cutechess-cli SPRT:
Score of Tuned_New vs Base_Old: 276 - 209 - 439  [0.536] 924
Elo difference: 25.2 +/- 16.2, LOS: 99.9 %, DrawRatio: 47.5 %
SPRT: llr 2.96 (100.6%), lbound -2.94, ubound 2.94 - H1 was accepted

🥇 ERET EPD test benchmark:
BM Solved: 37/103 (35.92%) -> 51/103 (49.51%)

❇️ 分发包更新
当前版本分发64位 AVX2，AVX512，Generic，32位Generic 4种可执行文件，以及安卓平台 arm64-v8a 和 x86_64 支持的 APK 文件。`,
    assets: [
      {
        name: 'custom_1024x2.nnue',
        size: 46142000,
        digest:
          'sha256:bbe60a167805e61f35e6d27ae7ac1bca2a7bf848b3b341abc0285984542da358',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/custom_1024x2.nnue',
      },
      {
        name: 'SparkFish.3.2.1-arm64-v8a-x86_64.apk',
        size: 38450000,
        digest:
          'sha256:7900db37b032ffa0c6b35810c2fd0cd8c8211e2801edb6d6dbe897d66b7065ac',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/SparkFish.3.2.1-arm64-v8a-x86_64.apk',
      },
      {
        name: 'SparkFish_AVX2.exe',
        size: 2450000,
        digest:
          'sha256:bd028bd1108cafbd44fd1c946176175b675ed66a984b5f9c42710c4619a55f2b',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/SparkFish_AVX2.exe',
      },
      {
        name: 'SparkFish_AVX512.exe',
        size: 2450000,
        digest:
          'sha256:c1505c95e7b9fb794602d3ee89929bd00e0baed8a2cf4090fb3f820fbafea61f',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/SparkFish_AVX512.exe',
      },
      {
        name: 'SparkFish_Generic.exe',
        size: 2420000,
        digest:
          'sha256:9c4d9cc81b3b8e41bc135c304b27aebfe2e6e6ad5386359f83a3e7d2bc3254d5',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/SparkFish_Generic.exe',
      },
      {
        name: 'SparkFish_win32.exe',
        size: 2180000,
        digest:
          'sha256:42630c65275ab2b964e5e27934ed9efcbfa6164050db4f652f8a6c0be66e5e55',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/SparkFish_win32.exe',
      },
      {
        name: 'src.zip',
        size: 142000,
        digest:
          'sha256:9e5e162ac12659d5822bc9a4a20290f1bae5f3ae6be9c472b9151b576133dd63',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2.1/src.zip',
      },
    ],
  },
  {
    id: 447801230,
    tag_name: '3.2',
    name: 'Spark 3.2',
    prerelease: false,
    published_at: '2026-11-14T17:34:17Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/3.2',
    body: `📖 Release Notes
🚀 Switched NNUE L1 feature transformer from HalfKAv2 512x2 to 1024x2 (custom_1024x2.nnue).
🚀 Added Pairwise sparse fc_0 acceleration & Finny Table in nnue.hpp.
🐛 Fixed inverted improving condition in Futility Pruning & eliminated CorrHist double-counting in TT.
✨ AVX2 vectorized refresh_perspective(), Lazy SMP thread depth-skipping diversity, and multi-source Correction History.
🚀 Improvement / 改进幅度：47+ ELO`,
    assets: [
      {
        name: 'custom_1024x2.nnue',
        size: 46142000,
        digest:
          'sha256:03377823e694d77597bd47d423603dc7067d353b4c22190926e03231dfb00938',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2/custom_1024x2.nnue',
      },
      {
        name: 'SparkFish_AVX2.exe',
        size: 2440000,
        digest:
          'sha256:a38e1adcdf2c9ae3723c0b87a5bcafd7dfc343580480d20eb100308e1ded877d',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2/SparkFish_AVX2.exe',
      },
      {
        name: 'SparkFish_AVX512.exe',
        size: 2440000,
        digest:
          'sha256:a1de2b33836dffc0aadce80e8f8991eb0d396b40adf04aea7d96021a71219ca0',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2/SparkFish_AVX512.exe',
      },
      {
        name: 'SparkFish_Generic.exe',
        size: 2410000,
        digest:
          'sha256:9807fd032fcca8a49aaf9d4b567e398a856adf21104be65c070d5300c0e4a336',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2/SparkFish_Generic.exe',
      },
      {
        name: 'src.zip',
        size: 140000,
        digest:
          'sha256:cb4be92260f8f0fcb37f30fd0b98d8c8ad89fa7c702994c8fd5d8101d4ff44e5',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.2/src.zip',
      },
    ],
  },
  {
    id: 442519820,
    tag_name: '3.1',
    name: 'Spark 3.1',
    prerelease: false,
    published_at: '2026-11-10T16:40:08Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/3.1',
    body: `📖 V3.1 Release Notes:
🐛修复了合法性检查前置与 LMR Fail-High 漏重搜漏洞。
✨ 引入 Aspiration Windows（期望窗口搜索）、Razoring（浅层剃刀剪枝）、吃子走法免 SEE 快捷放行与全量 2-Ply Continuation History。
✨ 同步 NNUE 权重文件到 20261110 版本。
🚀 Improvement / 提升：+149.8 +/- 47.6 Elo (128 games SPRT H1 accepted)`,
    assets: [
      {
        name: 'book.bin',
        size: 177973984,
        digest:
          'sha256:5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.1/book.bin',
      },
      {
        name: 'SparkFish3.1.zip',
        size: 21840000,
        digest:
          'sha256:6d361776bb5baa2b12f555a81c2365c007d82ca43092ad8abb392662e8c9ea10',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.1/SparkFish3.1.zip',
      },
    ],
  },
  {
    id: 439373537,
    tag_name: '3.0',
    name: 'Spark 3.0',
    prerelease: false,
    published_at: '2026-11-09T16:46:17Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/3.0',
    body: `📝 Release Notes (English)
🚀 Full Transition to NNUE: Removed the Hand-Crafted Evaluation (HCE) mode and switched exclusively to NNUE evaluation.
💥 Streamlined Codebase: Simplified the codebase by retiring the complex manual rules required by the legacy HCE.
💥 Lightweight HalfKAv2 Architecture: Introduced a lightweight HalfKAv2 network trained on Stockfish (SF) datasets.
💥 300–400 Elo Gain: Verified the release via cutechess-cli SPRT testing.

更新日志 (中文)：
🚀 全面转向 NNUE 评估：完全移除了手工评估（HCE）模式，现已全面转为使用 NNUE 评估。
💥 引入轻量化 HalfKAv2 架构与预训练 NNUE 权重文件，实测棋力提升幅度约为 300–400 Elo。`,
    assets: [
      {
        name: 'book.bin',
        size: 177973984,
        digest:
          'sha256:5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.0/book.bin',
      },
      {
        name: 'NNUE.Pytorch.zip',
        size: 9859006,
        digest:
          'sha256:d948ccc23fbb0faca938e954814faaf699e07313c0f31dd6f6e3adbc7628e40d',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.0/NNUE.Pytorch.zip',
      },
      {
        name: 'Spark.3.0.zip',
        size: 21685764,
        digest:
          'sha256:fa7429f0a2a98c2cd98e419516984f632cee11a32f7ac2598e334a1a9090ddff',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/3.0/Spark.3.0.zip',
      },
    ],
  },
  {
    id: 430108412,
    tag_name: '1.4.1',
    name: 'Spark 1.4.1',
    prerelease: false,
    published_at: '2026-10-31T18:25:05Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/1.4.1',
    body: `Changelogs:
This version has almost 100+elo improvement compared to previous one.
Tested in Cutechess-cli Standard: 122 - 51 - 80 [0.640] 253 (+100.2 +/- 36.3 Elo)`,
    assets: [
      {
        name: 'Sparkchess.1.4.1.HCE.zip',
        size: 110814706,
        digest:
          'sha256:fb922c06fb13e28ba1f76f6ed76f13ee8c1f64a440c000e8171efe2a93e2bd67',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/1.4.1/Sparkchess.1.4.1.HCE.zip',
      },
    ],
  },
  {
    id: 420928433,
    tag_name: '1.3',
    name: 'Spark 1.3',
    prerelease: true,
    published_at: '2026-10-22T16:06:31Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/1.3',
    body: `Changelog: SparkFish V1.3 Release
Updated NNUE trainer, Classical Eval precision, and timing control.`,
    assets: [
      {
        name: 'sparkchess_engine_v13.zip',
        size: 630160,
        digest:
          'sha256:b7114f6d3ee80b28fc2a36a43fd8d0dfb539e06e012a98c41e0c1e9bc89f41f6',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/1.3/sparkchess_engine_v13.zip',
      },
    ],
  },
  {
    id: 417278027,
    tag_name: '1.0',
    name: 'Spark 1.0',
    prerelease: true,
    published_at: '2026-10-19T12:43:49Z',
    html_url:
      'https://github.com/Charles017001/SparkFish/releases/tag/1.0',
    body: `Use chess gui with UCI to play with the engine`,
    assets: [
      {
        name: 'sparkchess.test.zip',
        size: 110014171,
        digest:
          'sha256:c5b31b960416e1c60988558b454a813679a9ad667d9bce270b4c30fa22ce09d4',
        browser_download_url:
          'https://github.com/Charles017001/SparkFish/releases/download/1.0/sparkchess.test.zip',
      },
    ],
  },
];

function loadCachedReleases(): GitHubReleaseItem[] {
  try {
    const raw = localStorage.getItem(RELEASES_CACHE_KEY);
    if (!raw) return INITIAL_RELEASES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.releases) && parsed.releases.length > 0) {
      return parsed.releases;
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_RELEASES;
}

export default function App() {
  const [lang, setLang] = useState<AppLang>(() => {
    const saved = localStorage.getItem('sparkfish_lang_v3');
    return saved === 'zh' || saved === 'fr' || saved === 'en' ? saved : 'en';
  });
  const [releases, setReleases] = useState<GitHubReleaseItem[]>(() =>
    loadCachedReleases()
  );
  const [activeView, setActiveView] = useState<'home' | 'cloud-play' | 'analysis' | 'live' | 'history' | 'puzzles'>('home');
  const [[homeSlideIdx, homeSlideDir], setHomeSlide] = useState<[number, number]>([0, 1]);
  const slideLockUntilRef = useRef<number>(0);
  const slideScrollRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [userMenuOpen, setUserMenuOpen] = useState<boolean>(false);
  const [lichessBusy, setLichessBusy] = useState<boolean>(false);
  const [oauthToast, setOauthToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const oauthHandledRef = useRef<boolean>(false);
  const [isLoadingReleases, setIsLoadingReleases] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const t = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  useEffect(() => {
    localStorage.setItem('sparkfish_lang_v3', lang);
    document.documentElement.lang =
      lang === 'en' ? 'en' : lang === 'fr' ? 'fr' : 'zh-CN';
    document.title =
      lang === 'en'
        ? 'SparkFish — A Chess Engine Powered by NNUE'
        : lang === 'fr'
        ? "SparkFish — Un moteur d'échecs propulsé par NNUE"
        : 'SparkFish — 搭载NNUE的国际象棋引擎官方网站';
  }, [lang]);

  const fetchGitHubReleases = useCallback(async (forceRefresh = false) => {
    if (!forceRefresh) {
      try {
        const raw = localStorage.getItem(RELEASES_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (
            parsed?.timestamp &&
            Date.now() - parsed.timestamp < RELEASES_CACHE_TTL_MS &&
            Array.isArray(parsed.releases) &&
            parsed.releases.length > 0
          ) {
            setReleases(parsed.releases);
            return;
          }
        }
      } catch {
        // Proceed to network fetch
      }
    }

    setIsLoadingReleases(true);
    try {
      // 1. Always try the build-time same-origin snapshot first (immune to GitHub API rate limits)
      try {
        const snapRes = await fetch(RELEASES_SNAPSHOT_URL, {
          cache: 'no-cache',
        });
        if (snapRes.ok) {
          const snapData = await snapRes.json();
          if (Array.isArray(snapData) && snapData.length > 0) {
            setReleases(snapData);
            const now = new Date();
            setLastSyncedAt(
              `${String(now.getHours()).padStart(2, '0')}:${String(
                now.getMinutes()
              ).padStart(2, '0')}`
            );
            try {
              localStorage.setItem(
                RELEASES_CACHE_KEY,
                JSON.stringify({ timestamp: Date.now(), releases: snapData })
              );
            } catch {
              // Ignore quota errors
            }
          }
        }
      } catch {
        // Snapshot may not exist in local dev; continue to live API
      }

      // 2. Try live GitHub API to pick up releases published after the last site build
      const res = await fetch(GITHUB_API_RELEASES_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setReleases(data);
          const now = new Date();
          const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
            now.getMinutes()
          ).padStart(2, '0')}`;
          setLastSyncedAt(timeStr);
          try {
            localStorage.setItem(
              RELEASES_CACHE_KEY,
              JSON.stringify({ timestamp: Date.now(), releases: data })
            );
          } catch {
            // Ignore quota errors
          }
          return;
        }
      }

      const latestRes = await fetch(GITHUB_API_LATEST_RELEASE_URL, {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      });
      if (latestRes.ok) {
        const latestData = await latestRes.json();
        if (latestData && latestData.tag_name) {
          setReleases((prev) => {
            const filtered = prev.filter((r) => r.tag_name !== latestData.tag_name);
            return [{ ...latestData, prerelease: false }, ...filtered];
          });
        }
      }
    } catch {
      // Retain cached / INITIAL_RELEASES snapshot
    } finally {
      setIsLoadingReleases(false);
    }
  }, []);

  useEffect(() => {
    fetchGitHubReleases(false);
  }, [fetchGitHubReleases]);

  useEffect(() => {
    let active = true;
    getCurrentUserProfile()
      .then((profile) => {
        if (active) setUser(profile);
      })
      .catch(() => {});

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        if (active) setUser(null);
      } else {
        getCurrentUserProfile()
          .then((profile) => {
            if (active) setUser(profile);
          })
          .catch(() => {});
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Close user dropdown on outside click
  useEffect(() => {
    if (!userMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [userMenuOpen]);

  // Auto-complete Lichess OAuth PKCE callback & persist binding to Supabase profiles
  useEffect(() => {
    if (!user || oauthHandledRef.current || !hasLichessOAuthCallback()) return;
    oauthHandledRef.current = true;
    setLichessBusy(true);
    exchangeLichessOAuthCallback()
      .then(async (lichessUsername) => {
        if (!lichessUsername) return;
        const updated = await linkLichessAccount(lichessUsername);
        setUser(updated);
        setOauthToast({
          type: 'ok',
          text:
            lang === 'en'
              ? `Linked Lichess: ${lichessUsername}`
              : lang === 'fr'
              ? `Lichess lié : ${lichessUsername}`
              : `已关联 Lichess 账号：${lichessUsername}`,
        });
        window.setTimeout(() => setOauthToast(null), 4000);
      })
      .catch((err) => {
        setOauthToast({
          type: 'err',
          text: err instanceof Error ? err.message : 'Lichess link failed',
        });
        window.setTimeout(() => setOauthToast(null), 5000);
      })
      .finally(() => setLichessBusy(false));
  }, [user, lang]);

  const handleLinkLichess = async () => {
    setUserMenuOpen(false);
    setLichessBusy(true);
    try {
      await startLichessOAuth();
    } catch (err) {
      setLichessBusy(false);
      setOauthToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to start Lichess OAuth',
      });
      window.setTimeout(() => setOauthToast(null), 5000);
    }
  };

  const handleUnlinkLichess = async () => {
    setLichessBusy(true);
    try {
      clearLichessAccessToken();
      const updated = await unlinkLichessAccount();
      setUser(updated);
      setOauthToast({
        type: 'ok',
        text: t('Unlinked Lichess account', '已解除 Lichess 关联', 'Compte Lichess délié'),
      });
      window.setTimeout(() => setOauthToast(null), 3500);
    } catch (err) {
      setOauthToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to unlink',
      });
      window.setTimeout(() => setOauthToast(null), 4000);
    } finally {
      setLichessBusy(false);
    }
  };

  const latestRelease =
    releases.find((r) => !r.prerelease) ||
    INITIAL_RELEASES.find((r) => !r.prerelease) ||
    releases[0] ||
    INITIAL_RELEASES[0];
  const latestVersionTag = (latestRelease.tag_name || '3.2.1').trim();
  const latestReleaseName = (latestRelease.name || `Spark ${latestVersionTag}`).trim();

  const HOME_SLIDES = [
    { id: 'hero', dotColor: '#F43F5E' },
    { id: 'how-and-history', dotColor: '#F59E0B' },
    { id: 'nnue-architecture-section', dotColor: '#06B6D4' },
    { id: 'play-and-analyze', dotColor: '#10B981' },
    { id: 'dual-engines-section', dotColor: '#06B6D4' },
    { id: 'support-section', dotColor: '#F59E0B' },
    { id: 'qa-section', dotColor: '#3B82F6' },
    { id: 'roadmap-section', dotColor: '#8B5CF6' },
    { id: 'lichess-section', dotColor: '#10B981' },
    { id: 'download-section', dotColor: '#F43F5E' },
    { id: 'changelog-section', dotColor: '#8B5CF6' },
  ] as const;

  const activeSlide = HOME_SLIDES[homeSlideIdx] || HOME_SLIDES[0];

  const goToHomeSlide = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(HOME_SLIDES.length - 1, nextIdx));
      setHomeSlide(([curr]) => {
        if (clamped === curr) return [curr, 0];
        return [clamped, clamped > curr ? 1 : -1];
      });
      if (slideScrollRef.current) {
        slideScrollRef.current.scrollTop = 0;
      }
    },
    [HOME_SLIDES.length]
  );

  const stepHomeSlide = useCallback(
    (delta: number) => {
      const now = Date.now();
      if (now < slideLockUntilRef.current) return;
      slideLockUntilRef.current = now + 760;
      setHomeSlide(([curr]) => {
        const next = Math.max(0, Math.min(HOME_SLIDES.length - 1, curr + delta));
        if (next === curr) return [curr, 0];
        return [next, delta > 0 ? 1 : -1];
      });
      if (slideScrollRef.current) {
        slideScrollRef.current.scrollTop = 0;
      }
    },
    [HOME_SLIDES.length]
  );

  const scrollToSection = (sectionId?: string) => {
    if (!sectionId || sectionId === 'top') {
      goToHomeSlide(0);
      return;
    }
    const targetId =
      sectionId === 'history-section' || sectionId === 'how-it-works-section'
        ? 'how-and-history'
        : sectionId === 'cloud-play-section' || sectionId === 'pgn-analysis-section'
        ? 'play-and-analyze'
        : sectionId;
    const idx = HOME_SLIDES.findIndex((s) => s.id === targetId);
    if (idx !== -1) {
      goToHomeSlide(idx);
    }
  };

  useEffect(() => {
    if (activeView !== 'home' || authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        const el = slideScrollRef.current;
        if (el && el.scrollHeight > el.clientHeight + 2) {
          if (el.scrollTop + el.clientHeight < el.scrollHeight - 4) return;
        }
        e.preventDefault();
        stepHomeSlide(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        const el = slideScrollRef.current;
        if (el && el.scrollHeight > el.clientHeight + 2) {
          if (el.scrollTop > 4) return;
        }
        e.preventDefault();
        stepHomeSlide(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, authModalOpen, stepHomeSlide]);

  const handleHomeWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (authModalOpen) return;
    if (Math.abs(e.deltaY) < 18) return;
    const el = slideScrollRef.current;
    if (el && el.scrollHeight > el.clientHeight + 2) {
      if (e.deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 4) {
        return;
      }
      if (e.deltaY < 0 && el.scrollTop > 4) {
        return;
      }
    }
    stepHomeSlide(e.deltaY > 0 ? 1 : -1);
  };

  const handleHomeTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleHomeTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startY = touchStartYRef.current;
    touchStartYRef.current = null;
    if (startY === null || authModalOpen) return;
    const endY = e.changedTouches[0]?.clientY ?? startY;
    const diff = startY - endY;
    if (Math.abs(diff) < 42) return;
    const el = slideScrollRef.current;
    if (el && el.scrollHeight > el.clientHeight + 2) {
      if (diff > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 4) {
        return;
      }
      if (diff < 0 && el.scrollTop > 4) {
        return;
      }
    }
    stepHomeSlide(diff > 0 ? 1 : -1);
  };

  const HOME_SLIDE_EASE = [0.22, 1, 0.36, 1] as const;
  const homeSlideVariants = {
    enter: (dir: number) => ({
      y: dir > 0 ? '12vh' : '-12vh',
      opacity: 0,
      scale: 0.97,
      filter: 'blur(10px)',
    }),
    center: {
      y: 0,
      opacity: 1,
      scale: 1,
      filter: 'blur(0px)',
      transition: { duration: 0.78, ease: HOME_SLIDE_EASE },
    },
    exit: (dir: number) => ({
      y: dir > 0 ? '-10vh' : '10vh',
      opacity: 0,
      scale: 0.98,
      filter: 'blur(8px)',
      transition: { duration: 0.56, ease: HOME_SLIDE_EASE },
    }),
  };

  if (activeView === 'cloud-play') {
    return (
      <CloudPlayView
        lang={lang}
        onBack={() => {
          setActiveView('home');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  if (activeView === 'analysis') {
    return (
      <>
        <PgnAnalysisView
          lang={lang}
          user={user}
          onOpenAuth={() => setAuthModalOpen(true)}
          onBack={() => {
            setActiveView('home');
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
        />
        <AuthModal
          open={authModalOpen}
          lang={lang}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={(profile) => setUser(profile)}
        />
      </>
    );
  }

  if (activeView === 'live') {
    return (
      <LichessLiveView
        lang={lang}
        onBack={() => {
          setActiveView('home');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  if (activeView === 'history') {
    return (
      <HistoryCanvasView
        lang={lang}
        onBack={() => {
          setActiveView('home');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  if (activeView === 'puzzles') {
    return (
      <PuzzleView
        lang={lang}
        lichessUsername={user?.lichessUsername}
        onBack={() => {
          setActiveView('home');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  return (
    <div
      className="relative h-dvh overflow-hidden flex flex-col bg-transparent text-[#111827]"
      onWheel={handleHomeWheel}
      onTouchStart={handleHomeTouchStart}
      onTouchEnd={handleHomeTouchEnd}
    >
      {/* Crisp White Canvas with Aurora Background */}
      <NnueNeuralBackground />

      {/* Top Navigation Bar — Minimalist Borderless Light Header */}
      <header className="shrink-0 z-30 bg-[#FAF9F6]/85 backdrop-blur-md">
        {/* Compact Soft Pastel-Rainbow Release Announcement Banner */}
        <a
          href="https://github.com/Charles017001/SparkFish/releases/tag/4.1-Alpha"
          target="_blank"
          rel="noopener noreferrer"
          className="block w-full px-3 py-1 text-center text-[11px] sm:text-xs font-medium text-[#181A1F] hover:opacity-90 transition-opacity"
          style={{
            background:
              'linear-gradient(90deg, rgba(244,63,94,0.16), rgba(245,158,11,0.16), rgba(16,185,129,0.16), rgba(6,182,212,0.16), rgba(59,130,246,0.16), rgba(139,92,246,0.16))',
          }}
        >
          SparkFish 4.1 Alpha available now!Get it from Github,and start play!
        </a>
        <div className="max-w-[1240px] mx-auto px-3.5 sm:px-8 lg:px-12 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Brand Logo & Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection();
            }}
            className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#181A1F] whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/Logo.png`}
              alt="SparkFish"
              className="w-7 h-7 rounded-md object-cover shadow-xs"
            />
            <span>SparkFish</span>
          </a>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4B5563]">
            <a
              href="#history-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('history-section');
              }}
              className="spark-nav-link hover:text-[#181A1F] transition-colors whitespace-nowrap shrink-0"
            >
              {t('History', '开发历史', 'Histoire')}
            </a>
            <a
              href="#lichess-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('lichess-section');
              }}
              className="spark-nav-link hover:text-[#181A1F] transition-colors whitespace-nowrap shrink-0"
            >
              {t('Lichess', 'Lichess 战绩', 'Lichess')}
            </a>
            <a
              href="#qa-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('qa-section');
              }}
              className="spark-nav-link hover:text-[#181A1F] transition-colors whitespace-nowrap shrink-0"
            >
              {t('Q&A', '常见问答', 'FAQ')}
            </a>
            <a
              href="#roadmap-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('roadmap-section');
              }}
              className="spark-nav-link hover:text-[#181A1F] transition-colors whitespace-nowrap shrink-0"
            >
              {t('Roadmap', '未来规划', 'Feuille de route')}
            </a>
          </nav>

          {/* Zone 3: Language Switcher & Minimalist Download Action */}
          <div className="flex items-center gap-2.5 sm:gap-5 shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-mono-tabular">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'en'
                    ? 'text-[#181A1F] font-semibold underline decoration-[#D93829] decoration-2 underline-offset-4'
                    : 'text-[#6B7280] hover:text-[#181A1F]'
                }`}
              >
                EN
              </button>
              <span className="text-[#181A1F]/20">/</span>
              <button
                type="button"
                onClick={() => setLang('zh')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'zh'
                    ? 'text-[#181A1F] font-semibold underline decoration-[#D93829] decoration-2 underline-offset-4'
                    : 'text-[#6B7280] hover:text-[#181A1F]'
                }`}
              >
                中文
              </button>
              <span className="text-[#181A1F]/20">/</span>
              <button
                type="button"
                onClick={() => setLang('fr')}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'fr'
                    ? 'text-[#181A1F] font-semibold underline decoration-[#D93829] decoration-2 underline-offset-4'
                    : 'text-[#6B7280] hover:text-[#181A1F]'
                }`}
              >
                FR
              </button>
            </div>

            <div className="hidden sm:block">
              <CrayonDownloadButton
                size="sm"
                onClick={() => scrollToSection('download-section')}
              >
                {t('Download', '下载引擎', 'Télécharger')}
              </CrayonDownloadButton>
            </div>

            {user ? (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F2F2EF] hover:bg-[#EAEAE5] text-xs font-mono-tabular font-semibold text-[#181A1F] transition-colors cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  <span className="max-w-[96px] truncate">{user.username}</span>
                  <ChevronDownIcon
                    className={`w-3 h-3 opacity-60 transition-transform duration-200 ${
                      userMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {userMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      transition={{ duration: 0.2, ease: HOME_SLIDE_EASE }}
                      className="absolute right-0 mt-2.5 w-64 rounded-2xl bg-white/95 backdrop-blur-xl shadow-[0_20px_50px_-14px_rgba(24,26,31,0.22)] border border-[#181A1F]/10 p-3 space-y-2.5 z-50"
                    >
                      <div className="px-2 pt-1 pb-2 border-b border-[#181A1F]/8 flex items-center justify-between gap-2">
                        <span className="font-mono-tabular text-xs font-bold text-[#181A1F] truncate">
                          {user.username}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#6B7280]">
                          SparkFish
                        </span>
                      </div>

                      {user.lichessUsername ? (
                        <div className="rounded-xl bg-[#F2F2EF]/80 p-2.5 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-[#181A1F] truncate">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0" />
                              <span className="truncate">{user.lichessUsername}</span>
                            </span>
                            <a
                              href={`https://lichess.org/@/${encodeURIComponent(user.lichessUsername)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#6B7280] hover:text-[#181A1F] shrink-0"
                              aria-label="Open Lichess profile"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          <button
                            type="button"
                            disabled={lichessBusy}
                            onClick={handleUnlinkLichess}
                            className="w-full py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[11px] font-medium text-[#4B5563] hover:text-[#DC2626] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
                          >
                            <Unlink className="w-3 h-3" />
                            <span>
                              {t('Unlink Lichess', '解除 Lichess 关联', 'Délier Lichess')}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={lichessBusy}
                          onClick={handleLinkLichess}
                          className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#10B981] via-[#06B6D4] to-[#3B82F6] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all hover:opacity-95 cursor-pointer disabled:opacity-45"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>
                            {t('Link Lichess Account', '关联 Lichess 账号', 'Lier un compte Lichess')}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          signOutAccount().catch(() => {});
                        }}
                        className="w-full py-2 px-3 rounded-xl hover:bg-[#F2F2EF] text-xs font-medium text-[#4B5563] hover:text-[#181A1F] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t('Log out', '退出登录', 'Déconnexion')}</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#F2F2EF] hover:bg-[#181A1F] text-xs font-semibold text-[#181A1F] hover:text-[#FAF9F6] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                <span>{t('Log In', '登录', 'Connexion')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Compact Mobile Secondary Link Bar */}
        <div className="md:hidden px-5 py-2 overflow-x-auto no-scrollbar">
          <nav className="flex items-center gap-5 text-xs font-medium text-[#4B5563]">
            <a
              href="#history-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('history-section');
              }}
              className="hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              {t('History', '开发历史', 'Histoire')}
            </a>
            <a
              href="#lichess-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('lichess-section');
              }}
              className="hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              {t('Lichess', 'Lichess 战绩', 'Lichess')}
            </a>
            <a
              href="#qa-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('qa-section');
              }}
              className="hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              {t('Q&A', '常见问答', 'FAQ')}
            </a>
            <a
              href="#roadmap-section"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('roadmap-section');
              }}
              className="hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              {t('Roadmap', '未来规划', 'Feuille de route')}
            </a>
          </nav>
        </div>
      </header>

      {/* Right-side Vertical Pagination Dots */}
      <div className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-30 hidden sm:flex flex-col items-center gap-2">
        {HOME_SLIDES.map((slide, idx) => {
          const isActive = idx === homeSlideIdx;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => goToHomeSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className="group p-0.5 cursor-pointer focus:outline-none"
            >
              <motion.span
                layout
                animate={{
                  height: isActive ? 22 : 7,
                  opacity: isActive ? 1 : 0.28,
                  backgroundColor: isActive ? slide.dotColor : '#181A1F',
                }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="block w-1.5 rounded-full group-hover:opacity-75"
              />
            </button>
          );
        })}
      </div>

      {/* Main Fullpage Slide Container */}
      <main
        id="top"
        ref={slideScrollRef}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col"
      >
        <div className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-10 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-10 flex flex-col justify-center">
          <AnimatePresence mode="wait" custom={homeSlideDir}>
            <motion.div
              key={activeSlide.id}
              custom={homeSlideDir}
              variants={homeSlideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="w-full"
            >
              {activeSlide.id === 'lichess-section' ? (
                <LichessSection
                  lang={lang}
                  onOpenLive={() => {
                    setActiveView('live');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                />
              ) : activeSlide.id === 'download-section' ? (
                <div id="download-section">
                  <DownloadSection
                    lang={lang}
                    section="download"
                    releases={releases}
                    isLoadingReleases={isLoadingReleases}
                    lastSyncedAt={lastSyncedAt}
                    onRefreshReleases={() => fetchGitHubReleases(true)}
                  />
                </div>
              ) : activeSlide.id === 'changelog-section' ? (
                <div id="changelog-section" className="space-y-8">
                  <DownloadSection
                    lang={lang}
                    section="changelog"
                    releases={releases}
                    isLoadingReleases={isLoadingReleases}
                    lastSyncedAt={lastSyncedAt}
                    onRefreshReleases={() => fetchGitHubReleases(true)}
                  />
                  {/* Quiet Borderless Footer */}
                  <footer className="rounded-3xl bg-[#F2F2EF] px-5 sm:px-8 lg:px-10 py-6">
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-6 text-xs text-[#6B7280]">
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                        <span className="font-display text-sm font-bold text-[#111827]">
                          SparkFish
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t(
                            `Open-Source NNUE Chess Engine · AGPL 3.0 · ${latestReleaseName}`,
                            `开源 NNUE 国际象棋引擎 · AGPL 3.0 · ${latestReleaseName}`,
                            `Moteur d'échecs NNUE Open-Source · AGPL 3.0 · ${latestReleaseName}`
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-6">
                        <button
                          type="button"
                          onClick={() => scrollToSection()}
                          className="hover:text-[#111827] transition-colors cursor-pointer"
                        >
                          {t('Overview', '引擎介绍', 'Aperçu')}
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollToSection('history-section')}
                          className="hover:text-[#111827] transition-colors cursor-pointer"
                        >
                          {t('History', '开发历史', 'Histoire')}
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollToSection('lichess-section')}
                          className="hover:text-[#111827] transition-colors cursor-pointer"
                        >
                          {t('Lichess', 'Lichess 战绩', 'Lichess')}
                        </button>
                        <button
                          type="button"
                          onClick={() => scrollToSection('download-section')}
                          className="hover:text-[#111827] transition-colors cursor-pointer"
                        >
                          {t('Download', '下载选项', 'Télécharger')}
                        </button>
                      </div>
                    </div>
                  </footer>
                </div>
              ) : (
                <OverviewSection
                  lang={lang}
                  latestVersionTag={latestVersionTag}
                  latestReleaseName={latestReleaseName}
                  activeSlideId={activeSlide.id}
                  onScrollToDownload={() => scrollToSection('download-section')}
                  onOpenCloudPlay={() => {
                    setActiveView('cloud-play');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                  onOpenAnalysis={() => {
                    setActiveView('analysis');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                  onOpenHistory={() => {
                    setActiveView('history');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                  onOpenPuzzles={() => {
                    if (!user?.lichessUsername) return;
                    setActiveView('puzzles');
                    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                  }}
                  hasLichessLinked={Boolean(user?.lichessUsername)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Subtle Scroll Next Cue */}
      {homeSlideIdx < HOME_SLIDES.length - 1 && (
        <motion.button
          type="button"
          onClick={() => stepHomeSlide(1)}
          aria-label="Next section"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.45, y: [0, 5, 0] }}
          transition={{
            opacity: { duration: 0.6, delay: 0.6 },
            y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 p-1.5 rounded-full text-[#181A1F] hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </motion.button>
      )}

      <AuthModal
        open={authModalOpen}
        lang={lang}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(profile) => setUser(profile)}
      />

      <AnimatePresence>
        {oauthToast && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-semibold shadow-lg backdrop-blur-md ${
              oauthToast.type === 'ok'
                ? 'bg-[#181A1F] text-white'
                : 'bg-[#D93829] text-white'
            }`}
          >
            {oauthToast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
