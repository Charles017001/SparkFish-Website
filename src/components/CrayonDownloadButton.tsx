import React from 'react';

interface CrayonDownloadButtonProps {
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Colorful frosted-glass CTA capsule with animated rainbow neon border.
 * On hover, transitions smoothly into a vibrant multi-color gradient with glow.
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

  const wrapperClasses = `group relative inline-flex rounded-full p-[1.5px] spark-rainbow-border transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-8px_rgba(139,92,246,0.45)] active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/50 ${className}`;

  const innerClasses = `relative inline-flex items-center justify-center gap-2 rounded-full backdrop-blur-md bg-white/80 text-[#181A1F] group-hover:bg-transparent group-hover:text-white transition-all duration-300 ${padClasses}`;

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={wrapperClasses}
      >
        <span className={innerClasses}>{children}</span>
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={wrapperClasses}>
      <span className={innerClasses}>{children}</span>
    </button>
  );
};
