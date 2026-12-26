import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw,
  ExternalLink,
  Download,
  HelpCircle,
  X,
} from 'lucide-react';
import { AppLang } from './OverviewSection';

export const GITHUB_REPO_URL =
  'https://github.com/Charles017001/SparkFish';

export const GITHUB_RELEASES_URL =
  'https://github.com/Charles017001/SparkFish/releases';

export const GITHUB_LATEST_RELEASE_URL =
  'https://github.com/Charles017001/SparkFish/releases/latest';

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  digest?: string | null;
  browser_download_url: string;
}

export interface GitHubReleaseItem {
  id: number;
  tag_name: string;
  name: string;
  prerelease?: boolean;
  published_at: string;
  html_url: string;
  body: string;
  assets: GitHubReleaseAsset[];
}

interface DownloadSectionProps {
  lang: AppLang;
  releases: GitHubReleaseItem[];
  isLoadingReleases: boolean;
  lastSyncedAt: string | null;
  onRefreshReleases: () => void;
  section?: 'download' | 'changelog' | 'all';
}

interface PlatformDownloadOption {
  label: string;
  fileHint: string;
  url: string;
  matchAsset: (assetNameLower: string) => boolean;
}

interface ResolvedDownloadOption {
  label: string;
  fileHint: string;
  url: string;
  sizeBytes?: number;
  matchedLatest: boolean;
}

interface PlatformDownloadColumn {
  id: 'windows' | 'linux' | 'android' | 'macos';
  name: string;
  options: PlatformDownloadOption[];
  icon: React.ReactNode;
}

const PLATFORM_DOWNLOADS: PlatformDownloadColumn[] = [
  {
    id: 'windows',
    name: 'Windows',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-6 h-6"
        aria-hidden="true"
      >
        <path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.9-1.801" />
      </svg>
    ),
    options: [
      {
        label: 'AVX2',
        fileHint: 'SparkFish.4.1.Alpha_avx2.exe',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish.4.1.Alpha_avx2.exe',
        matchAsset: (n) => (n.endsWith('.exe') || n.includes('win')) && n.includes('avx2'),
      },
      {
        label: 'BMI2',
        fileHint: 'SparkFish.4.1.Alpha_bmi2.exe',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish.4.1.Alpha_bmi2.exe',
        matchAsset: (n) => (n.endsWith('.exe') || n.includes('win')) && n.includes('bmi2'),
      },
      {
        label: 'AVX512',
        fileHint: 'SparkFish.4.1.Alpha_avx512.exe',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish.4.1.Alpha_avx512.exe',
        matchAsset: (n) => (n.endsWith('.exe') || n.includes('win')) && n.includes('avx512'),
      },
      {
        label: 'Generic',
        fileHint: 'SparkFish.4.1.Alpha_generic.exe',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish.4.1.Alpha_generic.exe',
        matchAsset: (n) => (n.endsWith('.exe') || n.includes('win')) && n.includes('generic'),
      },
      {
        label: '32-bit',
        fileHint: 'SparkFish.4.1.Alpha_32bit.exe',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish.4.1.Alpha_32bit.exe',
        matchAsset: (n) => (n.endsWith('.exe') || n.includes('win')) && (n.includes('32bit') || n.includes('x86')),
      },
    ],
  },
  {
    id: 'linux',
    name: 'Linux',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-6 h-6"
        aria-hidden="true"
      >
        <path d="M12 2C9.5 2 7.8 3.9 7.8 6.5c0 1.4.4 2.5.9 3.4-.9 1.3-1.8 3.1-1.8 5.2 0 1.8.6 3.3 1.5 4.3-.4.3-.9.7-.9 1.3 0 .8 1.1 1.3 2.5 1.3.9 0 1.7-.3 2-.8.3.5 1.1.8 2 .8 1.4 0 2.5-.5 2.5-1.3 0-.6-.5-1-.9-1.3.9-1 1.5-2.5 1.5-4.3 0-2.1-.9-3.9-1.8-5.2.5-.9.9-2 .9-3.4C16.2 3.9 14.5 2 12 2zm-1.4 3.8c.5 0 .9.5.9 1.1s-.4 1.1-.9 1.1-.9-.5-.9-1.1.4-1.1.9-1.1zm2.8 0c.5 0 .9.5.9 1.1s-.4 1.1-.9 1.1-.9-.5-.9-1.1.4-1.1.9-1.1zM12 8.2c1.1 0 2 .5 2 .9 0 .5-.9 1.1-2 1.1s-2-.6-2-1.1c0-.4.9-.9 2-.9zm0 3.3c1.9 0 3.2 1.8 3.2 4.1 0 2.1-1.3 3.7-3.2 3.7s-3.2-1.6-3.2-3.7c0-2.3 1.3-4.1 3.2-4.1z" />
      </svg>
    ),
    options: [
      {
        label: 'AVX2-BMI2',
        fileHint: 'sparkfish-4.1-linux-avx2-bmi2.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-linux-avx2-bmi2.zip',
        matchAsset: (n) => n.includes('linux') && n.includes('avx2') && n.includes('bmi2'),
      },
      {
        label: 'AVX2',
        fileHint: 'sparkfish-4.1-linux-avx2.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-linux-avx2.zip',
        matchAsset: (n) => n.includes('linux') && n.includes('avx2') && !n.includes('bmi2'),
      },
      {
        label: 'AVX512',
        fileHint: 'sparkfish-4.1-linux-avx512.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-linux-avx512.zip',
        matchAsset: (n) => n.includes('linux') && n.includes('avx512'),
      },
      {
        label: 'SSE4.1',
        fileHint: 'sparkfish-4.1-linux-sse41.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-linux-sse41.zip',
        matchAsset: (n) => n.includes('linux') && n.includes('sse41'),
      },
    ],
  },
  {
    id: 'android',
    name: 'Android',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-6 h-6"
        aria-hidden="true"
      >
        <path d="M17.523 15.3414c-.5511 0-.9993-.4486-.9993-.9997s.4483-.9993.9993-.9993c.5511 0 .9993.4483.9993.9993.0001.5511-.4482.9997-.9993.9997m-11.046 0c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4483.9993.9993 0 .5511-.4483.9997-.9993.9997m11.4045-6.02l1.9973-3.4592a.416.416 0 00-.1521-.5676.416.416 0 00-.5676.1521l-2.0223 3.503C15.5902 8.2439 13.8533 7.8508 12 7.8508s-3.5902.3931-5.1367 1.0989L4.841 5.4467a.4161.4161 0 00-.5677-.1521.4157.4157 0 00-.1521.5676l1.9973 3.4592C2.6889 11.1867.3432 14.6589 0 18.761h24c-.3435-4.1021-2.6892-7.5743-6.1185-9.4396" />
      </svg>
    ),
    options: [
      {
        label: 'Android (.zip)',
        fileHint: 'SparkFish-4.1-Android.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/SparkFish-4.1-Android.zip',
        matchAsset: (n) => n.includes('android') || n.endsWith('.apk'),
      },
    ],
  },
  {
    id: 'macos',
    name: 'macOS',
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-6 h-6"
        aria-hidden="true"
      >
        <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.64-.78 1.08-1.86.96-2.94-.93.04-2.06.62-2.72 1.4-.58.68-1.1 1.79-.96 2.84 1.04.08 2.08-.52 2.72-1.3" />
      </svg>
    ),
    options: [
      {
        label: 'ARM64',
        fileHint: 'sparkfish-4.1-macos-arm64.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-macos-arm64.zip',
        matchAsset: (n) => (n.includes('mac') || n.includes('darwin')) && n.includes('arm64'),
      },
      {
        label: 'X86_64-avx2',
        fileHint: 'sparkfish-4.1-macos-x86_64-avx2.zip',
        url: 'https://github.com/Charles017001/SparkFish/releases/download/4.1-Alpha/sparkfish-4.1-macos-x86_64-avx2.zip',
        matchAsset: (n) => (n.includes('mac') || n.includes('darwin')) && (n.includes('x86_64') || n.includes('avx2')),
      },
    ],
  },
];

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatDate(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  } catch {
    return iso.slice(0, 10);
  }
}

export const DownloadSection: React.FC<DownloadSectionProps> = ({
  lang,
  releases,
  isLoadingReleases,
  lastSyncedAt,
  onRefreshReleases,
  section = 'all',
}) => {
  const showDownload = section === 'all' || section === 'download';
  const showChangelog = section === 'all' || section === 'changelog';
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  const latestStableRelease =
    releases.find((r) => !r.prerelease) || releases[0];

  const displayVersionTag = (latestStableRelease?.tag_name || '4.0').trim();
  const releaseAssets = latestStableRelease?.assets || [];

  const resolveOption = (opt: PlatformDownloadOption): ResolvedDownloadOption => {
    const matched = releaseAssets.find((asset) =>
      opt.matchAsset(asset.name.toLowerCase())
    );
    if (matched) {
      return {
        label: opt.label,
        fileHint: matched.name,
        url: matched.browser_download_url,
        sizeBytes: matched.size,
        matchedLatest: true,
      };
    }
    return {
      label: opt.label,
      fileHint: opt.fileHint,
      url: opt.url,
      matchedLatest: false,
    };
  };

  const guideItems = [
    {
      platform: 'Windows & Linux',
      builds: [
        {
          name: 'AVX2',
          badge: tr('Recommended for most PCs', '绝大多数电脑首选', 'Recommandé'),
          desc: tr(
            'For almost all x86-64 CPUs released after 2013 (Intel 4th Gen Core Haswell or newer, AMD Ryzen all series / Excavator or newer). Offers the best balance of speed and compatibility.',
            '适用于 2013 年以后推出的绝大多数现代 x86-64 处理器（Intel 第 4 代酷睿 Haswell 及更新型号、AMD Ryzen 全系及更新型号）。兼顾高速 NNUE 向量加速与最佳兼容性，不确定时首选此版本。',
            'Pour la quasi-totalité des processeurs x86-64 sortis après 2013 (Intel Core 4e gén. Haswell ou plus récent, tous les AMD Ryzen). Meilleur équilibre entre vitesse et compatibilité.'
          ),
        },
        {
          name: 'AVX512',
          badge: tr('High-end modern CPUs', '高端现代 CPU', 'CPU modernes compatibles'),
          desc: tr(
            'For CPUs with hardware AVX-512 support (AMD Ryzen 7000/9000 Zen 4/5, Intel 11th Gen Rocket Lake, Xeon Scalable servers). Note: most Intel 12th–14th Gen consumer CPUs disable AVX-512—use AVX2 instead if it crashes on launch.',
            '适用于硬件支持 AVX-512 指令集的处理器（如 AMD 锐龙 7000/9000 系列 Zen 4/5、Intel 第 11 代酷睿、至强 Xeon 服务器等）。注意 Intel 12–14 代消费级酷睿通常屏蔽了 AVX-512，如无法启动请换回 AVX2。',
            'Pour les processeurs dotés de AVX-512 (AMD Ryzen 7000/9000 Zen 4/5, Intel 11e gén., Xeon Scalable). Note : la plupart des Intel 12e–14e gén. désactivent AVX-512 — utilisez AVX2 en cas de plantage.'
          ),
        },
      ],
    },
    {
      platform: 'Android',
      builds: [
        {
          name: 'ARM64 OEX (.apk)',
          badge: tr('64-bit ARM devices', '64 位安卓设备', 'Android 64 bits'),
          desc: tr(
            'For virtually all 64-bit ARM64 Android phones and tablets (2016+). Packaged as an Open Exchange (OEX) APK so chess GUIs like DroidFish, Chessis, or Analyze This detect SparkFish 4.0 automatically.',
            '适用于几乎所有 64 位 ARM64 架构的安卓手机和平板（2016 年后主流机型）。采用 Open Exchange (OEX) 封装，安装后可直接在 DroidFish、Chessis 等象棋软件中免配置加载。',
            'Pour presque tous les smartphones et tablettes Android ARM64 64 bits (2016+). Paquet OEX détecté automatiquement par DroidFish, Chessis ou Analyze This.'
          ),
        },
      ],
    },
    {
      platform: 'macOS',
      builds: [
        {
          name: 'ARM64',
          badge: tr('Apple Silicon (M1–M4)', 'Apple 芯片 (M1–M4)', 'Apple Silicon (M1–M4)'),
          desc: tr(
            'For Apple Silicon Macs released from late 2020 onward (M1, M2, M3, M4 series MacBook, iMac, Mac mini, Mac Studio). Native ARM64 binary with full NEON NNUE speed.',
            '适用于 2020 年底及之后搭载 Apple Silicon 自研芯片的 Mac（M1 / M2 / M3 / M4 系列 MacBook、iMac、Mac mini、Mac Studio），原生满速运行。',
            'Pour les Mac Apple Silicon (M1, M2, M3, M4, fin 2020 et plus récents). Binaire ARM64 natif à pleine vitesse.'
          ),
        },
        {
          name: 'X86_64-avx2',
          badge: tr('Intel Macs (2013+)', 'Intel 芯片 Mac (2013+)', 'Mac Intel (2013+)'),
          desc: tr(
            'For Intel-based x86-64 Macs built in 2013 or later (Haswell and newer Intel processors with AVX2).',
            '适用于 2013 年之后搭载 Intel 芯片的传统 x86-64 架构 Mac 机型（支持 AVX2 指令集）。',
            'Pour les Mac à processeur Intel x86-64 fabriqués à partir de 2013 (prenant en charge AVX2).'
          ),
        },
      ],
    },
  ];

  return (
    <div className={section === 'all' ? 'space-y-20' : 'w-full'}>
      {/* Download Options Section */}
      {showDownload && (
      <section
        style={{ animationDelay: '320ms' }}
        className="spark-reveal-item space-y-8"
      >
        <div className="flex flex-col md:flex-row items-start md:items-end justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#181A1F]">
              {tr(
                `Download SparkFish ${displayVersionTag}`,
                '下载选项',
                `Télécharger SparkFish ${displayVersionTag}`
              )}
            </h2>
            <p className="text-sm text-[#4B5563] max-w-2xl">
              {tr(
                `Download SparkFish ${displayVersionTag} builds for all platforms`,
                `下载 SparkFish ${displayVersionTag} 各平台版本`,
                `Télécharger SparkFish ${displayVersionTag} pour toutes les plateformes`
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#3B82F6] via-[#8B5CF6] to-[#F43F5E] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(139,92,246,0.45)]"
            >
              <span className="px-3.5 py-1.5 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent font-mono-tabular text-[#181A1F] group-hover:text-white inline-flex items-center gap-1.5 transition-all duration-300">
                <span>Charles017001/SparkFish</span>
                <ExternalLink className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </a>

            <button
              type="button"
              onClick={onRefreshReleases}
              disabled={isLoadingReleases}
              className="group relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#F59E0B] via-[#10B981] to-[#06B6D4] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(16,185,129,0.45)] cursor-pointer disabled:opacity-50"
            >
              <span className="px-3.5 py-1.5 rounded-full backdrop-blur-md bg-white/80 group-hover:bg-transparent text-[#181A1F] group-hover:text-white inline-flex items-center gap-1.5 transition-all duration-300">
                <RefreshCw
                  className={`w-3.5 h-3.5 transition-transform duration-300 group-hover:rotate-90 ${
                    isLoadingReleases ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {isLoadingReleases
                    ? tr('Syncing...', '同步中...', 'Synchronisation...')
                    : tr('Sync Releases', '同步最新版本', 'Actualiser')}
                </span>
              </span>
            </button>
          </div>
        </div>

        {/* Small Help Trigger Above Platform Columns */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs text-[#6B7280] hover:text-[#111827] underline decoration-[#111827]/25 hover:decoration-[#111827] underline-offset-4 transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>
              {tr(
                'Which option should I choose?',
                '我该选择哪个选项？',
                'Quelle option choisir ?'
              )}
            </span>
          </button>
        </div>

        {/* 4 Platforms Left-to-Right: Windows | Linux | Android | macOS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PLATFORM_DOWNLOADS.map((platform, idx) => (
            <div
              key={platform.id}
              className={`spark-sheen p-6 flex flex-col justify-between space-y-5 transition-all duration-300 ease-out hover:-translate-y-1 bg-[#F2F2EF] hover:bg-[#EAEAE5] ${
                idx % 2 === 0
                  ? 'rounded-[2rem] rounded-tl-lg'
                  : 'rounded-[2rem] rounded-br-lg'
              }`}
            >
              <div className="flex items-center justify-between gap-3 text-[#181A1F]">
                <div className="flex items-center gap-3">
                  <span className="text-[#181A1F] shrink-0">{platform.icon}</span>
                  <h3 className="font-display text-xl font-bold tracking-tight">
                    {platform.name}
                  </h3>
                </div>
                <span className="w-2 h-2 rounded-full bg-[#D93829]/75" aria-hidden="true" />
              </div>

              <div className="space-y-2 flex-1">
                {platform.options.map((rawOpt) => {
                  const opt = resolveOption(rawOpt);
                  return (
                    <a
                      key={`${platform.id}-${opt.label}-${opt.url}`}
                      href={opt.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[#FAF9F6] hover:bg-[#181A1F] text-[#181A1F] hover:text-[#FAF9F6] transition-all duration-200"
                      title={opt.fileHint}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-sm font-semibold leading-tight">
                            {opt.label}
                          </span>
                          {opt.sizeBytes ? (
                            <span className="font-mono-tabular text-[10px] text-[#6B7280] group-hover:text-[#FAF9F6]/65">
                              {formatBytes(opt.sizeBytes)}
                            </span>
                          ) : null}
                        </div>
                        <div className="font-mono-tabular text-[11px] text-[#6B7280] group-hover:text-[#FAF9F6]/70 truncate mt-0.5">
                          {opt.fileHint}
                        </div>
                      </div>
                      <Download className="w-4 h-4 text-[#6B7280] group-hover:text-[#FAF9F6] shrink-0 transition-transform group-hover:translate-y-0.5" />
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      )}

      {/* Translucent Frosted-Glass CPU & Architecture Guide Modal */}
      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-guide-title"
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/20 backdrop-blur-[3px] p-4 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="spark-modal-in w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#FAF9F6] rounded-3xl shadow-[0_24px_60px_rgba(24,26,31,0.2)] p-6 sm:p-8 space-y-6 text-[#181A1F]"
            >
              <div className="flex items-start justify-between gap-4 pb-2">
                <div className="space-y-1">
                  <h3
                    id="download-guide-title"
                    className="font-display text-lg sm:text-xl font-bold text-[#111827]"
                  >
                    {tr(
                      'Which SparkFish 4.0 Build Should I Choose?',
                      '我该选择哪个版本？',
                      'Quelle version de SparkFish 4.0 choisir ?'
                    )}
                  </h3>
                  <p className="text-xs text-[#4B5563]">
                    {tr(
                      'Match your operating system and CPU instruction set / architecture below.',
                      '请根据您的操作系统与处理器（CPU）年代 / 架构对应选择：',
                      "Sélectionnez la version correspondant à votre système et à l'architecture de votre processeur :"
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label={tr('Close', '关闭', 'Fermer')}
                  className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#111827]/[0.06] rounded-sm transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-5">
                {guideItems.map((group) => (
                  <div key={group.platform} className="space-y-2.5">
                    <div className="text-xs font-mono-tabular font-semibold tracking-wider uppercase text-[#C9402C]">
                      {group.platform}
                    </div>
                    <div className="space-y-3">
                      {group.builds.map((b) => (
                        <div
                          key={`${group.platform}-${b.name}`}
                          className="pl-3.5 border-l-2 border-[#111827]/15 space-y-1"
                        >
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <span className="font-mono-tabular text-sm font-bold text-[#111827]">
                              {b.name}
                            </span>
                            <span className="text-[11px] font-mono-tabular text-[#059669] font-medium">
                              {b.badge}
                            </span>
                          </div>
                          <p className="text-xs sm:text-[13px] text-[#4B5563] leading-relaxed">
                            {b.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Synced GitHub Releases Changelog */}
      {showChangelog && (
      <section
        id="changelog-section"
        style={{ animationDelay: '360ms' }}
        className="spark-reveal-item space-y-5 scroll-mt-24"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#111827]">
              {tr('Release Changelog', '版本迭代日志', 'Journal des versions')}
            </h3>
            <p className="text-xs text-[#6B7280] mt-1 font-mono-tabular">
              {tr(
                `Synced from GitHub Releases${
                  lastSyncedAt ? ` · Last synced ${lastSyncedAt}` : ''
                }`,
                `同步自 GitHub Releases${
                  lastSyncedAt ? ` · 最近同步 ${lastSyncedAt}` : ''
                }`,
                `Synchronisé depuis GitHub Releases${
                  lastSyncedAt ? ` · Mis à jour à ${lastSyncedAt}` : ''
                }`
              )}
            </p>
          </div>
        </div>

        <div className="space-y-4 max-h-[640px] overflow-y-auto pr-2">
          {releases.map((rel) => {
            const isLatestStable =
              latestStableRelease && rel.id === latestStableRelease.id;
            const isPreRelease = Boolean(rel.prerelease);

            return (
              <div
                key={rel.id || rel.tag_name}
                className="rounded-3xl bg-[#F2F2EF]/80 hover:bg-[#EAEAE5] p-6 space-y-3 transition-colors duration-200"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={rel.html_url || GITHUB_RELEASES_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-[#111827] hover:underline font-mono-tabular inline-flex items-center gap-1.5"
                    >
                      <span>
                        {(rel.name || `Spark ${rel.tag_name}`).replace(
                          /sparkchess/gi,
                          'SparkFish'
                        )}{' '}
                        (v{rel.tag_name.replace(/^v/i, '')})
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#6B7280]" />
                    </a>
                    {isLatestStable && (
                      <span className="text-[11px] font-mono-tabular font-medium text-[#059669]">
                        Latest
                      </span>
                    )}
                    {isPreRelease && (
                      <span className="text-[11px] font-mono-tabular font-medium text-[#B45309]">
                        Pre-release
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-mono-tabular text-[#6B7280]">
                    {formatDate(rel.published_at)}
                  </span>
                </div>

                {/* Unboxed Monospace Release Notes */}
                <div className="text-xs text-[#4B5563] whitespace-pre-wrap break-words leading-relaxed font-mono-tabular overflow-x-auto">
                  {rel.body
                    ? rel.body.trim().replace(/sparkchess/gi, 'SparkFish')
                    : tr(
                        'No detailed release notes provided.',
                        '暂无详细发布说明',
                        'Aucune note de version détaillée.'
                      )}
                </div>

                {/* Release Assets */}
                {rel.assets && rel.assets.length > 0 && (
                  <div className="text-[11px] text-[#6B7280] font-mono-tabular flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1">
                    <span>{tr('Assets:', '附件:', 'Fichiers :')}</span>
                    {rel.assets.map((asset, aIdx) => (
                      <React.Fragment key={asset.name}>
                        <a
                          href={rel.html_url || GITHUB_RELEASES_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#374151] hover:text-[#111827] hover:underline transition-colors"
                        >
                          {asset.name.replace(/sparkchess/gi, 'SparkFish')} (
                          {formatBytes(asset.size)})
                        </a>
                        {aIdx < rel.assets.length - 1 && (
                          <span aria-hidden="true">·</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      )}
    </div>
  );
};
