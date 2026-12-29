import React from 'react';

export type BookStickerKind =
  | 'king-spark'
  | 'lens-board'
  | 'crossed-knights'
  | 'detective-pawn'
  | 'bulb-bishop'
  | 'neural-chip'
  | 'balance-quill'
  | 'gpu-heart'
  | 'paper-plane'
  | 'treasure-crate'
  | 'trophy-star'
  | 'stamp-release'
  | 'city-skyline'
  | 'tram-ticket'
  | 'lighthouse'
  | 'coffee-book'
  | 'postage-compass'
  | 'camera-snap'
  | 'mountain-sun'
  | 'sakura-cloud';

interface BookStickerProps {
  kind: BookStickerKind;
  className?: string;
}

/**
 * Original die-cut retro-editorial vector stickers with crisp white borders.
 */
export const BookSticker: React.FC<BookStickerProps> = ({
  kind,
  className = 'w-24 h-24',
}) => {
  const drop = 'drop-shadow-[0_10px_18px_rgba(15,23,42,0.22)] select-none pointer-events-none';

  switch (kind) {
    case 'king-spark':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#2F54EB" stroke="#161616" strokeWidth="2.5" />
          <path d="M60 22v14M53 29h14" stroke="#FFD43B" strokeWidth="4" strokeLinecap="round" />
          <path d="M40 50c0-8 10-12 20-12s20 4 20 12l-5 24H45L40 50z" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="41" y="74" width="38" height="10" rx="4" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <circle cx="30" cy="40" r="5" fill="#FF5B5B" stroke="#161616" strokeWidth="2" />
          <path d="M92 36l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="#FFD43B" stroke="#161616" strokeWidth="1.5" />
        </svg>
      );

    case 'lens-board':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="14" y="14" width="92" height="92" rx="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="24" y="24" width="60" height="60" rx="8" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <rect x="24" y="24" width="30" height="30" fill="#1E3A8A" />
          <rect x="54" y="54" width="30" height="30" fill="#1E3A8A" />
          <circle cx="66" cy="64" r="21" fill="#BAE6FD" fillOpacity="0.88" stroke="#161616" strokeWidth="3" />
          <line x1="81" y1="79" x2="97" y2="95" stroke="#FF5B5B" strokeWidth="7" strokeLinecap="round" />
          <line x1="81" y1="79" x2="97" y2="95" stroke="#161616" strokeWidth="2" strokeLinecap="round" />
          <path d="M56 56a12 12 0 0 1 12-6" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'crossed-knights':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="12" y="18" width="96" height="84" rx="26" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="20" y="26" width="80" height="68" rx="18" fill="#FF5B5B" stroke="#161616" strokeWidth="2.5" />
          <path d="M36 78l4-26 10-10-4-6 12 2 6 12-6 10 8 18H36z" fill="#F4F0E6" stroke="#161616" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M84 78l-4-26-10-10 4-6-12 2-6 12 6 10-8 18h30z" fill="#1E3A8A" stroke="#161616" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M60 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7z" fill="#FFD43B" stroke="#161616" strokeWidth="2" />
        </svg>
      );

    case 'detective-pawn':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#0F766E" stroke="#161616" strokeWidth="2.5" />
          <circle cx="60" cy="48" r="12" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <path d="M48 64h24l8 22H40l8-22z" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M44 40c4-10 28-10 32 0H44z" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="72" cy="54" r="9" fill="#BAE6FD" stroke="#161616" strokeWidth="2.5" />
          <line x1="78" y1="60" x2="88" y2="70" stroke="#161616" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'bulb-bishop':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" />
          <path d="M60 28c-14 0-23 10-23 23 0 9 5 15 11 19v8h24v-8c6-4 11-10 11-19 0-13-9-23-23-23z" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="49" y="78" width="22" height="11" rx="4" fill="#2F54EB" stroke="#161616" strokeWidth="2.5" />
          <circle cx="53" cy="52" r="2.5" fill="#161616" />
          <circle cx="67" cy="52" r="2.5" fill="#161616" />
          <path d="M53 60c3 4 11 4 14 0" stroke="#161616" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <path d="M60 18v5M26 52h5M89 52h5" stroke="#FF5B5B" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    case 'neural-chip':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="14" y="14" width="92" height="92" rx="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="28" y="28" width="64" height="64" rx="14" fill="#2F54EB" stroke="#161616" strokeWidth="2.5" />
          <line x1="42" y1="20" x2="42" y2="28" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="60" y1="20" x2="60" y2="28" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="78" y1="20" x2="78" y2="28" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="42" y1="92" x2="42" y2="100" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="60" y1="92" x2="60" y2="100" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="78" y1="92" x2="78" y2="100" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="44" y1="44" x2="76" y2="60" stroke="#FFD43B" strokeWidth="2" />
          <line x1="44" y1="76" x2="76" y2="60" stroke="#FFD43B" strokeWidth="2" />
          <line x1="44" y1="60" x2="76" y2="44" stroke="#38BDF8" strokeWidth="2" />
          <circle cx="44" cy="44" r="6" fill="#FFD43B" stroke="#161616" strokeWidth="2" />
          <circle cx="44" cy="76" r="6" fill="#38BDF8" stroke="#161616" strokeWidth="2" />
          <circle cx="44" cy="60" r="6" fill="#F4F0E6" stroke="#161616" strokeWidth="2" />
          <circle cx="76" cy="44" r="6" fill="#F4F0E6" stroke="#161616" strokeWidth="2" />
          <circle cx="76" cy="60" r="7" fill="#FF5B5B" stroke="#161616" strokeWidth="2" />
        </svg>
      );

    case 'balance-quill':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <line x1="60" y1="30" x2="60" y2="86" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <line x1="34" y1="42" x2="86" y2="42" stroke="#161616" strokeWidth="3" strokeLinecap="round" />
          <path d="M26 62h16l-8-18-8 18z" fill="#FFD43B" stroke="#161616" strokeWidth="2" strokeLinejoin="round" />
          <path d="M78 62h16l-8-18-8 18z" fill="#FF5B5B" stroke="#161616" strokeWidth="2" strokeLinejoin="round" />
          <rect x="44" y="84" width="32" height="8" rx="4" fill="#1E3A8A" stroke="#161616" strokeWidth="2" />
        </svg>
      );

    case 'gpu-heart':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="10" y="22" width="100" height="76" rx="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="20" y="32" width="80" height="56" rx="12" fill="#FF5B5B" stroke="#161616" strokeWidth="2.5" />
          <circle cx="44" cy="60" r="15" fill="#161616" stroke="#F4F0E6" strokeWidth="2" />
          <circle cx="44" cy="60" r="5" fill="#FFD43B" />
          <circle cx="76" cy="60" r="15" fill="#161616" stroke="#F4F0E6" strokeWidth="2" />
          <circle cx="76" cy="60" r="5" fill="#38BDF8" />
          <path d="M60 22c-6-9-16-4-11 6l11 10 11-10c5-10-5-15-11-6z" fill="#FFD43B" stroke="#161616" strokeWidth="2.2" />
        </svg>
      );

    case 'paper-plane':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#38BDF8" stroke="#161616" strokeWidth="2.5" />
          <path d="M26 78c18 2 32-8 44-24" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 4" fill="none" />
          <path d="M32 58l58-24-20 58-14-20-24-14z" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M56 72l34-38" stroke="#1E3A8A" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M36 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="#FFD43B" stroke="#161616" strokeWidth="1.5" />
        </svg>
      );

    case 'treasure-crate':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="14" y="18" width="92" height="84" rx="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="26" y="54" width="68" height="38" rx="8" fill="#1E3A8A" stroke="#161616" strokeWidth="2.5" />
          <rect x="26" y="34" width="68" height="22" rx="8" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" />
          <rect x="52" y="50" width="16" height="14" rx="3" fill="#FF5B5B" stroke="#161616" strokeWidth="2.2" />
          <circle cx="42" cy="30" r="6" fill="#F4F0E6" stroke="#161616" strokeWidth="2" />
          <circle cx="76" cy="28" r="7" fill="#38BDF8" stroke="#161616" strokeWidth="2" />
        </svg>
      );

    case 'trophy-star':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#1E3A8A" stroke="#161616" strokeWidth="2.5" />
          <path d="M40 34h40v18c0 12-9 20-20 20s-20-8-20-20V34z" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M40 40H30c0 10 4 14 10 14M80 40h10c0 10-4 14-10 14" stroke="#FFD43B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <rect x="54" y="72" width="12" height="12" fill="#FFD43B" stroke="#161616" strokeWidth="2.2" />
          <rect x="42" y="82" width="36" height="10" rx="4" fill="#F4F0E6" stroke="#161616" strokeWidth="2.2" />
        </svg>
      );

    case 'stamp-release':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="40" fill="#F4F0E6" stroke="#2F54EB" strokeWidth="3" strokeDasharray="6 4" />
          <circle cx="60" cy="60" r="28" fill="#FF5B5B" stroke="#161616" strokeWidth="2.5" />
          <path d="M60 40l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1 5-12z" fill="#FFD43B" stroke="#161616" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case 'city-skyline':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="12" y="16" width="96" height="88" rx="22" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="20" y="24" width="80" height="72" rx="14" fill="#1E3A8A" stroke="#161616" strokeWidth="2.5" />
          <circle cx="76" cy="40" r="10" fill="#FFD43B" />
          <circle cx="80" cy="37" r="9" fill="#1E3A8A" />
          <rect x="28" y="54" width="16" height="40" fill="#38BDF8" stroke="#161616" strokeWidth="2" />
          <rect x="46" y="42" width="20" height="52" fill="#FF5B5B" stroke="#161616" strokeWidth="2" />
          <rect x="68" y="60" width="24" height="34" fill="#F4F0E6" stroke="#161616" strokeWidth="2" />
          <rect x="52" y="50" width="4" height="6" fill="#FFD43B" />
          <rect x="58" y="50" width="4" height="6" fill="#FFD43B" />
          <rect x="52" y="62" width="4" height="6" fill="#FFD43B" />
          <rect x="34" y="62" width="4" height="6" fill="#F4F0E6" />
          <rect x="74" y="68" width="4" height="6" fill="#1E3A8A" />
          <rect x="82" y="68" width="4" height="6" fill="#1E3A8A" />
        </svg>
      );

    case 'tram-ticket':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="10" y="24" width="100" height="72" rx="20" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="18" y="32" width="84" height="56" rx="12" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <rect x="28" y="42" width="64" height="32" rx="8" fill="#FFD43B" stroke="#161616" strokeWidth="2.5" />
          <rect x="35" y="49" width="14" height="12" rx="3" fill="#BAE6FD" stroke="#161616" strokeWidth="2" />
          <rect x="53" y="49" width="14" height="12" rx="3" fill="#BAE6FD" stroke="#161616" strokeWidth="2" />
          <rect x="71" y="49" width="14" height="12" rx="3" fill="#BAE6FD" stroke="#161616" strokeWidth="2" />
          <rect x="28" y="66" width="64" height="8" fill="#FF5B5B" stroke="#161616" strokeWidth="2" />
          <circle cx="40" cy="78" r="5" fill="#161616" />
          <circle cx="80" cy="78" r="5" fill="#161616" />
        </svg>
      );

    case 'lighthouse':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#BAE6FD" stroke="#161616" strokeWidth="2.5" />
          <path d="M52 36h16l5 48H47l5-48z" fill="#F4F0E6" stroke="#161616" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M50 52h20l1.5 12h-23L50 52z" fill="#FF5B5B" stroke="#161616" strokeWidth="2" />
          <rect x="53" y="28" width="14" height="9" rx="2" fill="#FFD43B" stroke="#161616" strokeWidth="2" />
          <path d="M51 28l9-8 9 8H51z" fill="#1E3A8A" stroke="#161616" strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 84c8-6 16-6 24 0s16 6 24 0 16-6 24 0" stroke="#0284C7" strokeWidth="5" strokeLinecap="round" fill="none" />
          <path d="M36 44c3-3 6-3 8 0 2-3 5-3 8 0" stroke="#161616" strokeWidth="2" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'coffee-book':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#FEF3C7" stroke="#161616" strokeWidth="2.5" />
          <path d="M38 50h36v18c0 10-8 18-18 18s-18-8-18-18V50z" fill="#FF5B5B" stroke="#161616" strokeWidth="2.5" />
          <path d="M74 54h6a7 7 0 0 1 0 14h-6" fill="none" stroke="#161616" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="56" cy="50" rx="18" ry="5" fill="#78350F" stroke="#161616" strokeWidth="2" />
          <path d="M48 40c-2-4 2-6 0-10M58 38c-2-4 2-6 0-10M68 41c-2-4 2-6 0-10" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'postage-compass':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="14" y="14" width="92" height="92" rx="16" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="22" y="22" width="76" height="76" rx="10" fill="#F4F0E6" stroke="#0F766E" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="60" cy="60" r="24" fill="#0F766E" stroke="#161616" strokeWidth="2.5" />
          <polygon points="60,40 66,60 60,80 54,60" fill="#F4F0E6" stroke="#161616" strokeWidth="1.8" />
          <polygon points="60,40 66,60 54,60" fill="#FF5B5B" />
          <circle cx="60" cy="60" r="4" fill="#FFD43B" stroke="#161616" strokeWidth="1.8" />
        </svg>
      );

    case 'camera-snap':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <rect x="12" y="26" width="96" height="68" rx="20" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <rect x="44" y="24" width="24" height="12" rx="4" fill="#FFD43B" stroke="#161616" strokeWidth="2.2" />
          <rect x="20" y="34" width="80" height="52" rx="12" fill="#2F54EB" stroke="#161616" strokeWidth="2.5" />
          <circle cx="60" cy="60" r="17" fill="#F4F0E6" stroke="#161616" strokeWidth="2.5" />
          <circle cx="60" cy="60" r="10" fill="#38BDF8" stroke="#161616" strokeWidth="2" />
          <circle cx="56" cy="56" r="3" fill="#FFFFFF" />
          <circle cx="84" cy="46" r="4.5" fill="#FF5B5B" stroke="#161616" strokeWidth="1.8" />
        </svg>
      );

    case 'mountain-sun':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#DBEAFE" stroke="#161616" strokeWidth="2.5" />
          <circle cx="72" cy="42" r="12" fill="#FFD43B" stroke="#161616" strokeWidth="2" />
          <path d="M24 84l24-36 18 24 12-16 20 28H24z" fill="#0F766E" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M40 60l8-12 7 10-5 2-4-4-6 4z" fill="#FFFFFF" stroke="#161616" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );

    case 'sakura-cloud':
      return (
        <svg viewBox="0 0 120 120" className={`${className} ${drop}`} aria-hidden="true">
          <circle cx="60" cy="60" r="50" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="#FCE7F3" stroke="#161616" strokeWidth="2.5" />
          <path d="M30 70c0-8 7-14 15-14 4-9 13-15 24-15 13 0 23 10 23 22 0 10-7 17-17 17H40c-6 0-10-4-10-10z" fill="#FFFFFF" stroke="#161616" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="48" cy="40" r="6" fill="#F472B6" stroke="#161616" strokeWidth="1.8" />
          <circle cx="80" cy="82" r="5" fill="#F472B6" stroke="#161616" strokeWidth="1.8" />
          <circle cx="38" cy="84" r="4" fill="#FFD43B" stroke="#161616" strokeWidth="1.6" />
        </svg>
      );
  }
};
