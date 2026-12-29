import React from 'react';

interface CrayonDownloadButtonProps {
  onClick?: () => void;
  href?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Laboratory tech CTA capsule with tech-blue to indigo hairline border.
 * Transitions cleanly to a solid tech gradient with subtle glow on hover.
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

  const wrapperClasses = `group relative inline-flex rounded-xl p-[1px] bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#4F46E5] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_26px_-8px_rgba(2,132,199,0.42)] active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]/40 ${className}`;

  const innerClasses = `relative inline-flex items-center justify-center gap-2 rounded-[11px] backdrop-blur-md bg-white/88 text-[#0F172A] group-hover:bg-transparent group-hover:text-white transition-all duration-300 ${padClasses}`;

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
