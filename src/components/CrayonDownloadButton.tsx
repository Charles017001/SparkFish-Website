import React from 'react';

interface CrayonDownloadButtonProps {
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Minimalist high-contrast charcoal CTA button with subtle lift micro-interaction.
 */
export const CrayonDownloadButton: React.FC<CrayonDownloadButtonProps> = ({
  onClick,
  href,
  children,
  size = 'md',
  className = '',
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'px-4 py-2 text-xs font-semibold rounded-full'
      : 'px-6 py-3 text-sm font-semibold rounded-full';

  const baseClasses = `group relative inline-flex items-center justify-center gap-2.5 bg-[#181A1F] hover:bg-[#272A33] text-[#FAF9F6] transition-all duration-300 ease-out hover:-translate-y-0.5 active:translate-y-0 hover:shadow-[0_10px_24px_-8px_rgba(24,26,31,0.35)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D93829]/40 ${sizeClasses} ${className}`;

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={baseClasses}
      >
        <span className="inline-flex items-center gap-2">{children}</span>
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClasses}>
      <span className="inline-flex items-center gap-2">{children}</span>
    </button>
  );
};
