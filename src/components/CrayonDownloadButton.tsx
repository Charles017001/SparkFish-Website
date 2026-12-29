import React from 'react';

interface CrayonDownloadButtonProps {
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Editorial hardcover button styled for the SparkFish field journal.
 */
export const CrayonDownloadButton: React.FC<CrayonDownloadButtonProps> = ({
  onClick,
  href,
  children,
  size = 'md',
  className = '',
}) => {
  const padClasses =
    size === 'sm' ? 'px-4 py-1.5 text-xs font-semibold' : 'px-6 py-3 text-sm font-semibold';

  const classes = `group inline-flex items-center justify-center gap-2 rounded-full bg-[#161616] hover:bg-[#1E3A8A] text-white border border-[#161616] hover:border-[#1E3A8A] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_22px_-8px_rgba(30,58,138,0.45)] active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]/40 ${padClasses} ${className}`;

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
      >
        {children}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={classes}>
      {children}
    </button>
  );
};
