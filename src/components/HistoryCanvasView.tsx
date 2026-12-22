import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ChevronDown } from 'lucide-react';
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

interface HistoryChapter {
  id: string;
  version: string;
  subtitle: string;
  fullTitle: string;
  accentGradient: string;
  dotColor: string;
  washBackground: string;
  detail?: ChapterDetail;
}

const CHAPTERS: HistoryChapter[] = [
  {
    id: 'v1',
    version: '1.x versions',
    subtitle: 'Start of the chess engine dev',
    fullTitle: '1.x versions-Start of the chess engine dev',
    accentGradient: 'from-[#F43F5E] via-[#F59E0B] to-[#FBBF24]',
    dotColor: '#F43F5E',
    washBackground: [
      'radial-gradient(50% 40% at 0% 0%, rgba(244, 63, 94, 0.16), transparent 72%)',
      'radial-gradient(48% 36% at 100% 0%, rgba(245, 158, 11, 0.15), transparent 72%)',
      'radial-gradient(44% 36% at 0% 100%, rgba(251, 191, 36, 0.12), transparent 72%)',
      'radial-gradient(46% 38% at 100% 100%, rgba(16, 185, 129, 0.11), transparent 72%)',
      'radial-gradient(40% 22% at 50% 0%, rgba(244, 63, 94, 0.08), transparent 75%)',
      'radial-gradient(40% 22% at 50% 100%, rgba(245, 158, 11, 0.08), transparent 75%)',
    ].join(', '),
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
    version: '3.x versions',
    subtitle: 'NNUE series and search improvements',
    fullTitle: '3.x versions-NNUE series and search improvements',
    accentGradient: 'from-[#10B981] via-[#06B6D4] to-[#3B82F6]',
    dotColor: '#06B6D4',
    washBackground: [
      'radial-gradient(50% 40% at 0% 0%, rgba(16, 185, 129, 0.15), transparent 72%)',
      'radial-gradient(48% 36% at 100% 0%, rgba(6, 182, 212, 0.16), transparent 72%)',
      'radial-gradient(46% 38% at 0% 100%, rgba(59, 130, 246, 0.12), transparent 72%)',
      'radial-gradient(46% 38% at 100% 100%, rgba(16, 185, 129, 0.13), transparent 72%)',
      'radial-gradient(42% 20% at 50% 0%, rgba(6, 182, 212, 0.09), transparent 75%)',
      'radial-gradient(42% 20% at 50% 100%, rgba(59, 130, 246, 0.08), transparent 75%)',
    ].join(', '),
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
    version: '4.x versions',
    subtitle: 'Custom options,and elite performance',
    fullTitle: '4.x versions-Custom options,and elite performance',
    accentGradient: 'from-[#3B82F6] via-[#8B5CF6] to-[#F43F5E]',
    dotColor: '#8B5CF6',
    washBackground: [
      'radial-gradient(50% 40% at 0% 0%, rgba(59, 130, 246, 0.15), transparent 72%)',
      'radial-gradient(48% 36% at 100% 0%, rgba(139, 92, 246, 0.16), transparent 72%)',
      'radial-gradient(46% 38% at 0% 100%, rgba(244, 63, 94, 0.12), transparent 72%)',
      'radial-gradient(48% 38% at 100% 100%, rgba(139, 92, 246, 0.14), transparent 72%)',
      'radial-gradient(42% 20% at 50% 0%, rgba(59, 130, 246, 0.09), transparent 75%)',
      'radial-gradient(42% 20% at 50% 100%, rgba(244, 63, 94, 0.08), transparent 75%)',
    ].join(', '),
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

const SLIDE_EASE = [0.22, 1, 0.36, 1] as const;

const slideVariants = {
  enter: (direction: number) => ({
    y: direction > 0 ? '14vh' : '-14vh',
    opacity: 0,
    scale: 0.965,
    filter: 'blur(12px)',
  }),
  center: {
    y: 0,
    opacity: 1,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: 0.85,
      ease: SLIDE_EASE,
    },
  },
  exit: (direction: number) => ({
    y: direction > 0 ? '-12vh' : '12vh',
    opacity: 0,
    scale: 0.975,
    filter: 'blur(10px)',
    transition: {
      duration: 0.65,
      ease: SLIDE_EASE,
    },
  }),
};

export const HistoryCanvasView: React.FC<HistoryCanvasViewProps> = ({
  lang,
  onBack,
}) => {
  const tr = <T,>(en: T, zh: T, fr: T): T =>
    lang === 'en' ? en : lang === 'fr' ? fr : zh;

  const [[activeIndex, direction], setSlide] = useState<[number, number]>([0, 1]);
  const [openDetailId, setOpenDetailId] = useState<string | null>(null);
  const lockUntilRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  const openDetailChapter = openDetailId
    ? CHAPTERS.find((c) => c.id === openDetailId && c.detail) || null
    : null;

  const goToIndex = useCallback((nextIdx: number) => {
    setSlide(([curr]) => {
      const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, nextIdx));
      if (clamped === curr) return [curr, 0];
      return [clamped, clamped > curr ? 1 : -1];
    });
  }, []);

  const stepSlide = useCallback(
    (delta: number) => {
      const now = Date.now();
      if (now < lockUntilRef.current) return;
      lockUntilRef.current = now + 780;
      setSlide(([curr]) => {
        const next = Math.max(0, Math.min(CHAPTERS.length - 1, curr + delta));
        if (next === curr) return [curr, 0];
        return [next, delta > 0 ? 1 : -1];
      });
    },
    []
  );

  // Wheel gesture switching (disabled while reading detail article)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (openDetailChapter) return;
    if (Math.abs(e.deltaY) < 18) return;
    stepSlide(e.deltaY > 0 ? 1 : -1);
  };

  // Touch swipe switching (disabled while reading detail article)
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (openDetailChapter) return;
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (openDetailChapter) return;
    const startY = touchStartYRef.current;
    touchStartYRef.current = null;
    if (startY === null) return;
    const endY = e.changedTouches[0]?.clientY ?? startY;
    const diff = startY - endY;
    if (Math.abs(diff) < 42) return;
    stepSlide(diff > 0 ? 1 : -1);
  };

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openDetailChapter) {
          setOpenDetailId(null);
        } else {
          onBack();
        }
        return;
      }
      if (openDetailChapter) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepSlide(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepSlide(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepSlide, onBack, openDetailChapter]);

  const chapter = CHAPTERS[activeIndex];
  const subtitleWords = chapter.subtitle.split(/\s+/);

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden bg-white text-[#181A1F] select-none"
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Animated Soft Pastel Multicolor Edge Wash */}
      <motion.div
        aria-hidden="true"
        key={`wash-${chapter.id}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1.0, ease: SLIDE_EASE }}
        className="pointer-events-none absolute inset-0"
        style={{ background: chapter.washBackground }}
      />

      {/* Base subtle pastel corner wash so transitions stay seamless */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            'radial-gradient(46% 36% at 0% 0%, rgba(244, 63, 94, 0.08), transparent 72%)',
            'radial-gradient(46% 36% at 100% 0%, rgba(245, 158, 11, 0.08), transparent 72%)',
            'radial-gradient(46% 38% at 0% 100%, rgba(16, 185, 129, 0.08), transparent 72%)',
            'radial-gradient(46% 38% at 100% 100%, rgba(139, 92, 246, 0.09), transparent 72%)',
          ].join(', '),
        }}
      />

      {/* Delicate Pastel Gradient Hairline Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 p-[3px]"
        style={{
          background:
            'linear-gradient(135deg, rgba(244,63,94,0.38), rgba(245,158,11,0.32), rgba(16,185,129,0.32), rgba(6,182,212,0.34), rgba(59,130,246,0.34), rgba(139,92,246,0.38))',
          WebkitMask:
            'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />

      {/* Subtle Soft Inner Border Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          boxShadow:
            'inset 0 0 90px -28px rgba(139, 92, 246, 0.14), inset 0 0 110px -36px rgba(6, 182, 212, 0.12)',
        }}
      />

      {/* Floating Back Button */}
      <motion.button
        type="button"
        onClick={() => {
          if (openDetailChapter) {
            setOpenDetailId(null);
          } else {
            onBack();
          }
        }}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: SLIDE_EASE }}
        className="fixed top-5 left-5 z-40 px-4 py-2 rounded-full bg-white/85 hover:bg-[#181A1F] text-[#181A1F] hover:text-white border border-[#181A1F]/10 text-xs font-medium inline-flex items-center gap-2 backdrop-blur-md shadow-xs transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{tr('Back', '返回', 'Retour')}</span>
      </motion.button>

      {/* Right-side Vertical Pagination Dots (hidden while reading detail article) */}
      {!openDetailChapter && (
        <div className="fixed right-5 sm:right-8 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-3">
          {CHAPTERS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToIndex(idx)}
                aria-label={item.fullTitle}
                className="group p-1 cursor-pointer focus:outline-none"
              >
                <motion.span
                  layout
                  animate={{
                    height: isActive ? 28 : 8,
                    opacity: isActive ? 1 : 0.3,
                    backgroundColor: isActive ? item.dotColor : '#181A1F',
                  }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  className="block w-2 rounded-full group-hover:opacity-80"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Animated Stage: Slide Overview vs. Editorial Detail View */}
      <AnimatePresence mode="wait">
        {openDetailChapter && openDetailChapter.detail ? (
          <motion.article
            key={`detail-${openDetailChapter.id}`}
            initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -16, filter: 'blur(8px)' }}
            transition={{ duration: 0.7, ease: SLIDE_EASE }}
            className="relative z-10 h-full w-full overflow-y-auto select-text px-5 sm:px-12 lg:px-16 pt-20 sm:pt-24 pb-16 sm:pb-20"
          >
            <div className="max-w-3xl mx-auto space-y-12">
              {/* Centered Staggered Two-Line Italic Heading */}
              <header className="flex flex-col items-center text-center gap-3 sm:gap-4 pt-4">
                <motion.div
                  initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.75, delay: 0.08, ease: SLIDE_EASE }}
                  className={`font-display italic font-bold text-5xl sm:text-6xl lg:text-7xl bg-gradient-to-r ${openDetailChapter.accentGradient} bg-clip-text text-transparent sm:-translate-x-8 leading-tight`}
                >
                  {openDetailChapter.detail.line1}
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 22, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 0.8, delay: 0.2, ease: SLIDE_EASE }}
                  className="font-display italic font-semibold text-2xl sm:text-3xl lg:text-4xl text-[#181A1F]/90 sm:translate-x-6 leading-snug max-w-2xl"
                >
                  {openDetailChapter.detail.line2}
                </motion.h1>

                <motion.span
                  aria-hidden="true"
                  initial={{ scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 }}
                  transition={{ duration: 0.8, delay: 0.34, ease: SLIDE_EASE }}
                  className={`mt-4 block h-[1.5px] w-32 sm:w-44 rounded-full origin-center bg-gradient-to-r ${openDetailChapter.accentGradient} opacity-65`}
                />
              </header>

              {/* Editorial Newspaper Body (Italic + Oversized Drop Cap) */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.38, ease: SLIDE_EASE }}
                className="font-display italic text-[15.5px] sm:text-[18.5px] leading-[1.82] sm:leading-[1.95] text-[#181A1F]/88 space-y-6 sm:space-y-7 text-justify"
              >
                <p
                  className={`first-letter:float-left first-letter:font-display first-letter:italic first-letter:font-bold first-letter:text-6xl sm:first-letter:text-7xl first-letter:leading-[0.82] first-letter:mr-3 first-letter:mt-1.5 ${
                    openDetailChapter.id === 'v3'
                      ? 'first-letter:text-[#06B6D4]'
                      : openDetailChapter.id === 'v4'
                      ? 'first-letter:text-[#8B5CF6]'
                      : 'first-letter:text-[#F43F5E]'
                  }`}
                >
                  {openDetailChapter.detail.leadParagraph}
                </p>

                {openDetailChapter.detail.paragraphs.map((para, pIdx) => (
                  <p key={pIdx}>{para}</p>
                ))}

                {openDetailChapter.detail.subheading && (
                  <div className="pt-4 space-y-4">
                    <h2 className="font-display italic font-bold text-xl sm:text-2xl text-[#181A1F] text-left">
                      {openDetailChapter.detail.subheading}
                    </h2>
                    {openDetailChapter.detail.closingParagraph && (
                      <p>{openDetailChapter.detail.closingParagraph}</p>
                    )}
                  </div>
                )}
              </motion.div>
            </div>
          </motion.article>
        ) : (
          <motion.div
            key="slide-overview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: SLIDE_EASE }}
            className="relative z-10 h-full w-full flex items-center justify-center px-5 sm:px-14 lg:px-20"
          >
            <AnimatePresence mode="wait" custom={direction}>
              <motion.section
                key={chapter.id}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                className="w-full max-w-4xl flex flex-col items-center text-center gap-6"
              >
                {/* Subtle Chapter Index */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 0.55, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.12, ease: SLIDE_EASE }}
                  className="font-mono-tabular italic text-xs tracking-[0.28em] text-[#181A1F]"
                >
                  {String(activeIndex + 1).padStart(2, '0')} /{' '}
                  {String(CHAPTERS.length).padStart(2, '0')}
                </motion.div>

                {/* Primary Italic Version Title */}
                <h1 className="font-display italic font-bold tracking-tight leading-[1.12] flex flex-col items-center gap-3 sm:gap-4">
                  <motion.span
                    initial={{ opacity: 0, y: 26, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{ duration: 0.85, delay: 0.08, ease: SLIDE_EASE }}
                    className={`text-4xl sm:text-6xl lg:text-7xl bg-gradient-to-r ${chapter.accentGradient} bg-clip-text text-transparent pb-1`}
                  >
                    {chapter.version}
                  </motion.span>

                  {/* Animated Expanding Pastel Hairline Divider */}
                  <motion.span
                    aria-hidden="true"
                    initial={{ scaleX: 0, opacity: 0 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={{ duration: 0.8, delay: 0.24, ease: SLIDE_EASE }}
                    className={`block h-[2px] w-24 sm:w-36 rounded-full origin-center bg-gradient-to-r ${chapter.accentGradient} opacity-75`}
                  />

                  {/* Staggered Natural Fade-in Italic Subtitle */}
                  <span className="text-xl sm:text-3xl lg:text-4xl font-semibold text-[#181A1F]/90 flex flex-wrap items-center justify-center gap-x-[0.32em] gap-y-1 max-w-3xl">
                    {subtitleWords.map((word, wIdx) => (
                      <motion.span
                        key={`${chapter.id}-${wIdx}`}
                        initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{
                          duration: 0.72,
                          delay: 0.26 + wIdx * 0.055,
                          ease: SLIDE_EASE,
                        }}
                        className="inline-block"
                      >
                        {word}
                      </motion.span>
                    ))}
                  </span>
                </h1>

                {/* Compact Multicolored See details Button */}
                <motion.button
                  type="button"
                  onClick={() => {
                    if (chapter.detail) {
                      setOpenDetailId(chapter.id);
                    }
                  }}
                  initial={{ opacity: 0, y: 16, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{
                    duration: 0.7,
                    delay: 0.28 + subtitleWords.length * 0.055 + 0.08,
                    ease: SLIDE_EASE,
                  }}
                  className="group mt-2 relative inline-flex rounded-full p-[1.5px] bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] via-[#10B981] via-[#3B82F6] to-[#8B5CF6] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-8px_rgba(139,92,246,0.45)] cursor-pointer"
                >
                  <span className="px-5 py-2 rounded-full backdrop-blur-md bg-white/90 group-hover:bg-transparent text-xs font-semibold tracking-wide text-[#181A1F] group-hover:text-white inline-flex items-center transition-all duration-300">
                    See details
                  </span>
                </motion.button>
              </motion.section>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle Scroll Next Cue */}
      {!openDetailChapter && activeIndex < CHAPTERS.length - 1 && (
        <motion.button
          type="button"
          onClick={() => stepSlide(1)}
          aria-label="Next slide"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.55, y: [0, 6, 0] }}
          transition={{
            opacity: { duration: 0.6, delay: 0.8 },
            y: { duration: 2.2, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 p-2 rounded-full text-[#181A1F] hover:opacity-100 transition-opacity cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </motion.button>
      )}
    </div>
  );
};
