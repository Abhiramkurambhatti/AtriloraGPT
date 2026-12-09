import React from 'react';

interface AtriloraLogoProps {
  variant?: 'sidebar' | 'hero';
}

export const AtriloraMark: React.FC<{ className?: string }> = ({
  className = 'w-9 h-9',
}) => (
  <svg
    viewBox="0 0 64 56"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Atrilora Logo"
  >
    {/* Geometric A frame */}
    <path
      d="M32 4L10 49H19.5L24.2 38.5H39.8L44.5 49H54L32 4ZM27.3 31.2L32 20.5L36.7 31.2H27.3Z"
      className="fill-neutral-900 dark:fill-ivory"
    />
    {/* Warm gold swoosh */}
    <path
      d="M6 52C15.5 39.2 29.8 31.8 47.5 32.8C35.2 35.2 24.4 41.4 16.2 52H6Z"
      fill="#C8A878"
    />
  </svg>
);

export const AtriloraLogo: React.FC<AtriloraLogoProps> = ({
  variant = 'sidebar',
}) => {
  if (variant === 'hero') {
    return (
      <div className="inline-flex flex-col items-center gap-3">
        <div className="inline-flex items-center gap-4">
          <AtriloraMark className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
          <div className="w-[1.5px] h-11 bg-[#C8A878]/80 rounded-full" />
          <div className="text-left">
            <div className="font-brand text-2xl sm:text-3xl font-semibold tracking-[0.18em] text-neutral-900 dark:text-ivory leading-none">
              ATRILORA<span className="text-[#C8A878] font-medium ml-1">GPT</span>
            </div>
            <div className="font-brand text-[11px] sm:text-xs font-medium tracking-[0.42em] text-[#B89660] dark:text-[#C8A878] mt-1.5 uppercase">
              TECHNOLOGIES
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <AtriloraMark className="w-8 h-7 shrink-0" />
      <div className="w-[1px] h-7 bg-[#C8A878]/75 shrink-0" />
      <div className="min-w-0">
        <div className="font-brand text-[14px] font-semibold tracking-[0.16em] text-neutral-900 dark:text-ivory leading-none">
          ATRILORA<span className="text-[#C8A878] font-medium ml-0.5">GPT</span>
        </div>
        <div className="font-brand text-[8.5px] font-medium tracking-[0.34em] text-[#B89660] dark:text-[#C8A878] mt-1 uppercase leading-none">
          TECHNOLOGIES
        </div>
      </div>
    </div>
  );
};
