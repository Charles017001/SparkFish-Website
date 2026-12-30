import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  X,
} from 'lucide-react';
import { AppLang } from './OverviewSection';

interface HistoryCanvasViewProps {
  lang: AppLang;
  onBack: () => void;
}

interface ChapterDetail {
  line1: string;
  line2: string;
  leadParagraph: string;
  paragraphs: string[];
  subheading?: string;
  closingParagraph?: string;
}

interface ChapterStamp {
  code: string;
  label: string;
  color: string;
  rotate: number;
}

interface HistoryChapter {
  id: string;
  pageTag: string;
  version: string;
  subtitle: string;
  heroMetric: string;
  heroUnit: string;
  subMetric: string;
  subUnit: string;
  leftBg: string;
  leftText: string;
  leftMuted: string;
  accentColor: string;
  stickerSrc: string;
  stickerAlt: string;
  stamps: ChapterStamp[];
  detail: ChapterDetail;
}

const CHAPTERS: HistoryChapter[] = [
  {
    id: 'v1',
    pageTag: 'Nº 01 · ORIGIN',
    version: '1.x versions',
    subtitle: 'Start of the chess engine dev',
    heroMetric: '1.x',
    heroUnit: 'from sparring idea to SPRT-tested engine',
    subMetric: '+100',
    subUnit: 'Elo gained via Texel tuning in 1.4.1',
    leftBg: '#FF5B5B',
    leftText: '#161616',
    leftMuted: 'rgba(22, 22, 22, 0.72)',
    accentColor: '#FF5B5B',
    stickerSrc: `${import.meta.env.BASE_URL}assets/sticker-v1.png`,
    stickerAlt: 'SparkFish 1.x explorer sticker',
    stamps: [
      { code: '1.0', label: '1800–1900', color: '#1E3A8A', rotate: -6 },
      { code: '1.3', label: 'FIRST NNUE', color: '#B91C1C', rotate: 4 },
      { code: 'HCE', label: 'CLASSICAL', color: '#0F766E', rotate: -3 },
      { code: '1.4', label: 'TEXEL +100', color: '#1E40AF', rotate: 5 },
      { code: 'SPRT', label: 'H1 PASSED', color: '#161616', rotate: -4 },
    ],
    detail: {
      line1: '1.0-1.4.1',
      line2: 'The discovery between NNUE and Classical eval',
      leadParagraph:
        'Version 1.0 marks the starting point of this engine, which originated from my passion for chess. I have never been particularly fond of Stockfish or many other powerful engines—not because they fail to provide accurate analysis or moves, but because I could never find a suitable "sparring partner" mode. I wanted to develop an engine that would be stronger than me, yet only by a manageable margin—one that could play against me, allowing me to truly enjoy the game. And so, Sparkfish was born.',
      paragraphs: [
        'Version 1.0 was initially quite rudimentary, lacking almost all the pruning techniques and search refinements found in advanced chess engines; its playing strength was only around 1800–1900 Elo. Nevertheless, it offered me a very enjoyable playing experience at the time, which inspired me to develop it into a full-fledged chess engine. Naturally, I wanted it to retain—or perhaps incorporate new—options that would allow it to mimic human-like moves.',
        'With these ideas in mind, I created a GitHub repository and began releasing version 1.3. This version introduced a functional NNUE network for the first time; however, due to my limited experience in developing training tools and the training process itself, the network was virtually unusable. Consequently, I reverted to a hand-crafted evaluation system, focusing on refining various evaluation parameters and the specifics of endgame evaluation.',
      ],
      subheading: 'A Turning Point at Version 1.4: A Full Return to HCE',
      closingParagraph:
        'After repeatedly hitting roadblocks with NNUE training, I decided to shift my focus back to developing an HCE (Hand-Crafted Evaluation) system. I realized that, in terms of conceptual clarity, HCE might actually be superior to NNUE. Consequently, I stripped the NNUE components from version 1.3 and dedicated my efforts entirely to HCE development. Through resources on chess programming, I learned about two tuning methods for HCE: SPSA and Texel. Further research revealed that I could use a "quiet-labeled" EPD dataset to perform Texel tuning, allowing me to optimize the piece-value parameters within the HCE framework. After implementing the necessary changes, I integrated a Texel tuning command directly into the engine’s terminal and ran the optimization using the EPD dataset. Around this time, I began looking for a more reliable way to gauge improvements in the engine\'s playing strength. Previously, for versions 1.0 and 1.3, I had simply set two engine versions to play against each other via a GUI—a rather imprecise method that I have since discarded. I discovered a much more robust approach: SPRT (Sequential Probability Ratio Test), provided by Cutechess-cli. By having the new and old versions of the engine play hundreds or even thousands of games against one another, SPRT provides an estimated range for the Elo gain and uses an H1 hypothesis test to determine whether the new version is statistically stronger than the old one. Upon completing these tests, I was thrilled to find that the version optimized via Texel performed nearly 100 Elo points better than version 1.3. Delighted by this result, I immediately released SparkChess version 1.4 (1.4.1).',
    },
  },
  {
    id: 'v3',
    pageTag: 'Nº 02 · REWRITE',
    version: '3.x versions',
    subtitle: 'NNUE series and search improvements',
    heroMetric: '+400',
    heroUnit: 'Elo leap over 1.4.1 with modern pruning',
    subMetric: '6',
    subUnit: 'streamlined core source files in pure rewrite',
    leftBg: '#FFD43B',
    leftText: '#161616',
    leftMuted: 'rgba(22, 22, 22, 0.72)',
    accentColor: '#D97706',
    stickerSrc: `${import.meta.env.BASE_URL}assets/sticker-v3.png`,
    stickerAlt: 'SparkFish 3.x NNUE engineer sticker',
    stamps: [
      { code: '3.0', label: 'HALFKAV2', color: '#0F766E', rotate: 4 },
      { code: '1024', label: 'L1 LAYER', color: '#1E3A8A', rotate: -5 },
      { code: '3.1', label: 'PRUNING', color: '#B45309', rotate: 3 },
      { code: '3.2.1', label: 'SPSA +20', color: '#161616', rotate: -4 },
      { code: 'LC0', label: 'DATASET', color: '#0369A1', rotate: 5 },
    ],
    detail: {
      line1: '3.0-3.2.1',
      line2: 'Pure rewrite and the NNUE eval',
      leadParagraph:
        'After a long period of deliberation, I remained firmly committed to extending the engine to incorporate a pure NNUE evaluation system. The decision to rewrite the engine was a significant undertaking. I opted for a streamlined codebase consisting of just six source files, each with a distinct, well-defined role within the engine’s operation—a structure that greatly simplified debugging, testing, and code modification. I also integrated Gemini to assist with programming and code review. This led to the release of the 3.0 series, which utilizes the "HalfKav2" network architecture—the same architecture once employed by Stockfish. We set the L1 layer to 1024 dimensions and proceeded to train the network using the NNUE PyTorch trainer. As the engine did not support self-play at the time, we relied on publicly available datasets from Leela Chess Zero for the training process.',
      paragraphs: [
        'Version 3.1, which followed, immediately introduced numerous improvements to the search process. We incorporated several excellent pruning techniques found in modern engines; these well-established methods yielded significant performance gains almost instantly. SparkFish began to make a qualitative leap in Elo rating, outperforming version 1.4.1 by nearly 400 points in the vast majority of cases.',
        'However, not all issues can be resolved simply by layering these techniques together. Each engine has its own "sweet spot"—an optimal set of configuration parameters, such as pruning thresholds—that requires fine-tuning via SPSA (Simultaneous Perturbation Stochastic Approximation). This was the primary focus of our 3.2.1 release: we optimized the default, empirically-derived parameters, resulting in an additional gain of approximately 20 Elo. With this, the 3.x series has reached a highly refined state, providing a solid foundation that allows us to continue iterating and developing an even better, next-generation version.',
      ],
    },
  },
  {
    id: 'v4',
    pageTag: 'Nº 03 · NEXT GEN',
    version: '4.x versions',
    subtitle: 'Custom options,and elite performance',
    heroMetric: '4.x',
    heroUnit: 'dual-track release strategy: 4.0 & 4.1',
    subMetric: 'CCRL',
    subUnit: 'cloud-trained networks & human-style options',
    leftBg: '#2F54EB',
    leftText: '#F8FAFC',
    leftMuted: 'rgba(248, 250, 252, 0.78)',
    accentColor: '#2F54EB',
    stickerSrc: `${import.meta.env.BASE_URL}assets/sticker-v4.png`,
    stickerAlt: 'SparkFish 4.x crowned fish sticker',
    stamps: [
      { code: '4.0', label: 'K32H3 NET', color: '#1E3A8A', rotate: -4 },
      { code: 'GPU', label: 'CLOUD TRAIN', color: '#B45309', rotate: 5 },
      { code: '4.1', label: 'BULLET NET', color: '#0F766E', rotate: -3 },
      { code: '960', label: 'CHESS960', color: '#B91C1C', rotate: 4 },
      { code: 'TB', label: 'TABLEBASE', color: '#161616', rotate: -5 },
    ],
    detail: {
      line1: '4.0 to 4.x',
      line2: 'Elite performance,and custom options and ideas',
      leadParagraph:
        'Building upon the foundation of the 3.0 series, we proceeded to develop version 4.0. This marked a shift in our development approach: we decided to advance two versions—4.0 and 4.1—simultaneously. For version 4.0, we integrated the K32H3 neural network (which Stockfish still utilizes today) and, for the first time, leveraged cloud-based GPUs to accelerate our training process. Given our dual-track strategy—which positioned 4.0 as a conservative, incremental update—the primary changes, beyond minor bug fixes and refinements, centered on the neural network architecture. This constitutes the official release of our latest version.',
      paragraphs: [
        'At the same time, we have not forgotten the original vision that inspired the development of this engine. In the upcoming version 4.1—currently under development—we have implemented a custom network architecture based on Bullet, and introduced new UCI options designed to emulate the playing styles of human chess players. Furthermore, we have identified and resolved several critical bugs that had persisted since version 3.0. This version also includes support for Chess960 and endgame tablebases. We are as eager as anyone to get this latest 4.1 version into your hands. As it is still undergoing testing, we won’t go into exhaustive detail here; however, you are welcome to visit our GitHub repository to download and explore the specific changes in each test build.',
        'Meanwhile, our version 4.0 recently made an appearance in the CCRL test matches, though we do not yet have a definitive score. Once we receive an official rating, we look forward to sharing further updates on our progress with you!',
      ],
    },
  },
];

const SPREAD_EASE = [0.22, 1, 0.36, 1] as const;

const spreadVariants = {
  enter: (dir: number) => ({
    x: dir > 0 ? 48 : -48,
    opacity: 0,
    scale: 0.975,
    rotateY: dir > 0 ? -4 : 4,
  }),
  center: {
    x: 0,
    opacity: 1,
    scale: 1,
    rotateY: 0,
    transition: { duration: 0.5, ease: SPREAD_EASE },
  },
  exit: (dir: number) => ({
    x: dir > 0 ? -44 : 44,
    opacity: 0,
    scale: 0.975,
    rotateY: dir > 0 ? 4 : -4,
    transition: { duration: 0.34, ease: SPREAD_EASE },
  }),
};

const H_TICKS = Array.from({ length: 22 }, (_, i) => i + 1);
const V_TICKS = Array.from({ length: 10 }, (_, i) => i + 1);

export const HistoryCanvasView: React.FC<HistoryCanvasViewProps> = ({
  lang,
  onBack,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [[activeIndex, direction], setSlide] = useState<[number, number]>([0, 1]);
  const [openDetailId, setOpenDetailId] = useState<string | null>(null);
  const lockRef = useRef(0);
  const touchXRef = useRef<number | null>(null);

  const chapter = CHAPTERS[activeIndex];
  const openDetailChapter = openDetailId
    ? CHAPTERS.find((c) => c.id === openDetailId) || null
    : null;

  const goToIndex = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, nextIdx));
    setSlide(([curr]) => {
      if (clamped === curr) return [curr, 0];
      return [clamped, clamped > curr ? 1 : -1];
    });
  }, []);

  const stepSlide = useCallback(
    (delta: number) => {
      if (openDetailId) return;
      const now = Date.now();
      if (now < lockRef.current) return;
      lockRef.current = now + 420;
      setSlide(([curr]) => {
        const next = (curr + delta + CHAPTERS.length) % CHAPTERS.length;
        return [next, delta >= 0 ? 1 : -1];
      });
    },
    [openDetailId]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openDetailId) setOpenDetailId(null);
        else onBack();
      } else if (!openDetailId && e.key === 'ArrowRight') {
        stepSlide(1);
      } else if (!openDetailId && e.key === 'ArrowLeft') {
        stepSlide(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDetailId, onBack, stepSlide]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (openDetailId || touchXRef.current === null) return;
    const dx = touchXRef.current - (e.changedTouches[0]?.clientX ?? touchXRef.current);
    touchXRef.current = null;
    if (Math.abs(dx) > 48) {
      stepSlide(dx > 0 ? 1 : -1);
    }
  };

  return (
    <div
      className="relative h-dvh w-full overflow-hidden select-none flex flex-col justify-between"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      style={{
        backgroundColor: '#EEF2F7',
        backgroundImage: [
          'radial-gradient(circle at 14% 18%, rgba(255, 182, 182, 0.24), transparent 44%)',
          'radial-gradient(circle at 86% 20%, rgba(186, 230, 253, 0.34), transparent 46%)',
          'radial-gradient(circle at 78% 84%, rgba(253, 230, 138, 0.26), transparent 48%)',
          'radial-gradient(circle at 22% 82%, rgba(199, 210, 254, 0.28), transparent 46%)',
          'radial-gradient(rgba(100, 116, 139, 0.18) 1px, transparent 1px)',
        ].join(', '),
        backgroundSize: '100% 100%, 100% 100%, 100% 100%, 100% 100%, 28px 28px',
      }}
    >
      {/* Subtle light studio frame and index numbers */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 border border-[#64748B]/20 rounded-xl hidden sm:block"
      >
        <div className="absolute -top-3.5 left-4 right-4 flex justify-between text-[9px] font-mono-tabular text-[#64748B]/65">
          {H_TICKS.map((n) => (
            <span key={`t-${n}`}>{n}</span>
          ))}
        </div>
        <div className="absolute -bottom-3.5 left-4 right-4 flex justify-between text-[9px] font-mono-tabular text-[#64748B]/65">
          {H_TICKS.map((n) => (
            <span key={`b-${n}`}>{n}</span>
          ))}
        </div>
        <div className="absolute top-4 bottom-4 -left-3.5 flex flex-col justify-between text-[9px] font-mono-tabular text-[#64748B]/65">
          {V_TICKS.map((n) => (
            <span key={`l-${n}`}>{n}</span>
          ))}
        </div>
        <div className="absolute top-4 bottom-4 -right-3.5 flex flex-col justify-between text-[9px] font-mono-tabular text-[#64748B]/65">
          {V_TICKS.map((n) => (
            <span key={`r-${n}`}>{n}</span>
          ))}
        </div>
      </div>

      {/* Top Controls */}
      <header className="relative z-30 shrink-0 px-4 sm:px-8 pt-4 sm:pt-7 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            if (openDetailId) setOpenDetailId(null);
            else onBack();
          }}
          aria-label="Back"
          className="w-10 h-10 rounded-full bg-white text-[#161616] shadow-md hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 text-[#161616] text-xs font-mono-tabular font-semibold shadow-md">
          <span>SPARKFISH LOG</span>
          <span className="opacity-35">·</span>
          <span>
            {String(activeIndex + 1).padStart(2, '0')} / {String(CHAPTERS.length).padStart(2, '0')}
          </span>
        </div>
      </header>

      {/* Left / Right Circular Flip Buttons (desktop) */}
      {!openDetailChapter && (
        <>
          <button
            type="button"
            onClick={() => stepSlide(-1)}
            aria-label="Previous chapter"
            className="hidden sm:flex fixed left-3 sm:left-8 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-white text-[#161616] shadow-lg hover:scale-105 transition-transform items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => stepSlide(1)}
            aria-label="Next chapter"
            className="hidden sm:flex fixed right-3 sm:right-8 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-white text-[#161616] shadow-lg hover:scale-105 transition-transform items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Main Notebook Spread Stage */}
      <main className="relative z-20 flex-1 min-h-0 flex items-start sm:items-center justify-center px-2.5 sm:px-20 py-2 sm:py-6 overflow-y-auto sm:overflow-hidden">
        <AnimatePresence mode="wait" custom={direction}>
          {openDetailChapter ? (
            /* Open Detail Reading Spread */
            <motion.div
              key={`detail-${openDetailChapter.id}`}
              initial={{ opacity: 0, scale: 0.96, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={{ duration: 0.42, ease: SPREAD_EASE }}
              className="relative w-full max-w-[940px] max-h-full flex flex-col"
            >
              {/* Die-cut sticker perched on top-right corner */}
              <img
                src={openDetailChapter.stickerSrc}
                alt={openDetailChapter.stickerAlt}
                className="hidden md:block pointer-events-none select-none absolute -top-9 -right-10 w-24 h-24 object-contain z-30 rotate-6 drop-shadow-[0_10px_18px_rgba(0,0,0,0.28)]"
              />

              {/* Stitched Notebook Hard-Cover Frame */}
              <div className="rounded-[24px] p-[6px] bg-[#7DB87E] shadow-[0_30px_70px_-16px_rgba(45,85,48,0.34)] flex flex-col max-h-[calc(100dvh-8.5rem)] overflow-hidden">
                <div className="rounded-[18px] bg-[#F4F0E6] text-[#1E1E1E] overflow-y-auto px-6 py-7 sm:px-11 sm:py-9 space-y-6 select-text">
                  {/* Top Bar inside Detail Spread */}
                  <div className="flex items-start justify-between gap-4 border-b border-[#1E1E1E]/12 pb-5">
                    <div className="space-y-1">
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono-tabular font-bold tracking-wider text-white"
                        style={{ backgroundColor: openDetailChapter.accentColor }}
                      >
                        {openDetailChapter.pageTag}
                      </span>
                      <h2 className="font-editorial italic text-3xl sm:text-4xl font-bold text-[#161616] leading-tight">
                        {openDetailChapter.detail.line1}
                      </h2>
                      <p className="font-editorial italic text-base sm:text-lg text-[#4B5563]">
                        {openDetailChapter.detail.line2}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setOpenDetailId(null)}
                      aria-label="Close detail"
                      className="shrink-0 w-9 h-9 rounded-full bg-[#161616]/8 hover:bg-[#161616] text-[#161616] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Editorial Newspaper Copy (verbatim English) */}
                  <div className="space-y-5 text-[15px] sm:text-[15.5px] leading-[1.82] text-[#262626] font-editorial italic">
                    <p className="first-letter:float-left first-letter:text-5xl sm:first-letter:text-6xl first-letter:font-bold first-letter:leading-[0.82] first-letter:mr-2.5 first-letter:mt-1 first-letter:text-[#161616]">
                      {openDetailChapter.detail.leadParagraph}
                    </p>

                    {openDetailChapter.detail.paragraphs.map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}

                    {openDetailChapter.detail.subheading && (
                      <h3
                        className="pt-2 text-lg sm:text-xl font-bold"
                        style={{ color: openDetailChapter.accentColor }}
                      >
                        {openDetailChapter.detail.subheading}
                      </h3>
                    )}

                    {openDetailChapter.detail.closingParagraph && (
                      <p>{openDetailChapter.detail.closingParagraph}</p>
                    )}
                  </div>

                  <div className="pt-4 border-t border-[#1E1E1E]/10 flex justify-between items-center text-xs font-mono-tabular">
                    <span className="text-[#6B7280]">SPARKFISH ARCHIVE</span>
                    <button
                      type="button"
                      onClick={() => setOpenDetailId(null)}
                      className="px-4 py-1.5 rounded-full bg-[#161616] text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {tr('Back to spread', '返回跨页', 'Retour')}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            /* Two-Page Open Field Notebook Spread */
            <motion.div
              key={chapter.id}
              custom={direction}
              variants={spreadVariants}
              initial="enter"
              animate="center"
              exit="exit"
              className="relative w-full max-w-[900px]"
            >
              {/* Decorative peeking ticket stub on top edge */}
              <div
                aria-hidden="true"
                className="hidden sm:block absolute -top-5 right-[24%] bg-[#1E3A5F] text-white/90 text-[10px] font-mono-tabular px-3.5 py-1.5 rounded-t-md shadow-md rotate-[-2deg] z-0"
              >
                Greetings from SparkFish
              </div>

              {/* Decorative peeking barcode stub on bottom edge */}
              <div
                aria-hidden="true"
                className="hidden sm:flex items-center gap-1 absolute -bottom-5 right-[14%] bg-[#F4F0E6] border border-[#D4CFC2] px-3 py-1.5 rounded-b-md shadow-md rotate-[2deg] z-0"
              >
                {[3, 1, 2, 1, 4, 1, 2, 2, 1, 3, 1, 2, 1, 3, 1, 1, 2].map((w, i) => (
                  <span
                    key={i}
                    className="h-4 bg-[#2C2C2C]"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>

              {/* Hard-Cover Notebook Rim */}
              <div className="relative z-10 rounded-[24px] p-[5px] sm:p-[6px] bg-[#7DB87E] shadow-[0_32px_70px_-18px_rgba(45,85,48,0.38)]">
                <div className="relative rounded-[18px] overflow-hidden grid grid-cols-1 md:grid-cols-2 min-h-[420px] sm:min-h-[470px]">
                  {/* Center spine shadow & stitch dashes (desktop) */}
                  <div
                    aria-hidden="true"
                    className="hidden md:block pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-10 z-20"
                    style={{
                      background:
                        'linear-gradient(to right, rgba(0,0,0,0), rgba(0,0,0,0.16) 49%, rgba(255,255,255,0.22) 51%, rgba(0,0,0,0))',
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="hidden md:flex flex-col justify-evenly pointer-events-none absolute top-6 bottom-6 left-1/2 -translate-x-1/2 z-30"
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <span
                        key={idx}
                        className="w-[3px] h-4 rounded-full bg-white/75 shadow-xs"
                      />
                    ))}
                  </div>

                  {/* Left Solid-Color Statement Page */}
                  <div
                    className="relative p-7 sm:p-10 flex flex-col justify-between"
                    style={{
                      backgroundColor: chapter.leftBg,
                      color: chapter.leftText,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#161616] text-white text-[10px] font-mono-tabular font-bold tracking-wider">
                        {chapter.pageTag}
                      </span>
                    </div>

                    <div className="my-3 sm:my-7 space-y-2">
                      <div className="font-display font-bold tracking-tighter text-[3.4rem] sm:text-[6.25rem] leading-[0.9]">
                        {chapter.heroMetric}
                      </div>
                      <p
                        className="font-editorial italic text-base sm:text-lg leading-snug max-w-xs"
                        style={{ color: chapter.leftMuted }}
                      >
                        {chapter.subtitle}
                      </p>
                      <p
                        className="text-xs font-mono-tabular uppercase tracking-wide pt-1"
                        style={{ color: chapter.leftMuted }}
                      >
                        {chapter.heroUnit}
                      </p>
                    </div>

                    <div
                      className="pt-4 border-t flex items-baseline gap-3"
                      style={{
                        borderColor:
                          chapter.leftText === '#161616'
                            ? 'rgba(22,22,22,0.22)'
                            : 'rgba(248,250,252,0.25)',
                      }}
                    >
                      <span className="font-display font-bold text-3xl sm:text-4xl leading-none">
                        {chapter.subMetric}
                      </span>
                      <span
                        className="text-xs leading-snug max-w-[180px]"
                        style={{ color: chapter.leftMuted }}
                      >
                        {chapter.subUnit}
                      </span>
                    </div>
                  </div>

                  {/* Right Cream Paper Stamp Page */}
                  <div className="relative bg-[#F4F0E6] text-[#161616] p-7 sm:p-10 flex flex-col justify-between">
                    <div className="space-y-1 pr-4">
                      <h2 className="font-editorial text-2xl sm:text-[26px] font-bold tracking-tight text-[#161616]">
                        {chapter.version}
                      </h2>
                      <p className="text-[11px] font-mono-tabular uppercase tracking-[0.14em] text-[#6B7280]">
                        {tr('KEY MILESTONES, STAMPED', '关键里程碑印记', 'ÉTAPES CLÉS')}
                      </p>
                    </div>

                    {/* Vintage Ink Stamps Grid */}
                    <div className="grid grid-cols-3 gap-3 my-6 max-w-[280px]">
                      {chapter.stamps.map((st) => (
                        <div
                          key={st.code}
                          style={{
                            borderColor: st.color,
                            color: st.color,
                            transform: `rotate(${st.rotate}deg)`,
                          }}
                          className="aspect-square rounded-full border-2 border-dashed flex flex-col items-center justify-center text-center p-1 bg-white/45"
                        >
                          <span className="font-display font-bold text-sm leading-none">
                            {st.code}
                          </span>
                          <span className="text-[8px] font-mono-tabular font-semibold tracking-tight mt-0.5 leading-none">
                            {st.label}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Bottom Action: See details */}
                    <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#161616]/12">
                      <span className="text-[10px] font-mono-tabular text-[#6B7280] tracking-wider">
                        {chapter.detail.line1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenDetailId(chapter.id)}
                        className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#161616] hover:bg-[#1E3A8A] text-white text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 shadow-sm cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{tr('See details', 'See details', 'See details')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Die-Cut Cartoon Sticker Overlapping the Right Edge */}
              <motion.img
                key={`stk-${chapter.id}`}
                src={chapter.stickerSrc}
                alt={chapter.stickerAlt}
                initial={{ opacity: 0, scale: 0.78, rotate: -10 }}
                animate={{ opacity: 1, scale: 1, rotate: activeIndex % 2 === 0 ? 6 : -5 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.14 }}
                className="pointer-events-none select-none hidden md:block absolute -right-14 top-[18%] w-36 h-36 lg:w-40 lg:h-40 object-contain z-30 drop-shadow-[0_14px_24px_rgba(0,0,0,0.34)]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom Chapter Dots + Mobile Prev/Next Buttons */}
      <footer className="relative z-30 shrink-0 px-4 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-6 flex items-center justify-center gap-3 sm:gap-2.5">
        {!openDetailChapter && (
          <button
            type="button"
            onClick={() => stepSlide(-1)}
            aria-label="Previous chapter"
            className="sm:hidden w-8 h-8 rounded-full bg-white text-[#161616] shadow-sm border border-[#161616]/10 flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        <div className="flex items-center gap-2.5">
          {CHAPTERS.map((c, idx) => {
            const active = idx === activeIndex && !openDetailId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setOpenDetailId(null);
                  goToIndex(idx);
                }}
                aria-label={`Chapter ${c.version}`}
                className="p-1 cursor-pointer"
              >
                <span
                  className={`block h-2 rounded-full transition-all duration-300 ${
                    active ? 'w-7 bg-[#0F172A] shadow-xs' : 'w-2 bg-[#64748B]/35 hover:bg-[#64748B]/65'
                  }`}
                />
              </button>
            );
          })}
        </div>
        {!openDetailChapter && (
          <button
            type="button"
            onClick={() => stepSlide(1)}
            aria-label="Next chapter"
            className="sm:hidden w-8 h-8 rounded-full bg-white text-[#161616] shadow-sm border border-[#161616]/10 flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </footer>
    </div>
  );
};
