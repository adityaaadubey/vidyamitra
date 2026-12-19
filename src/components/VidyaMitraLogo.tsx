import React, { useId } from 'react';

interface VidyaMitraLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
  animated?: boolean;
}

const SIZE_MAP = {
  sm: 22,
  md: 28,
  lg: 38,
  xl: 52,
};

/**
 * Gemini-inspired 4-point luminous sparkle star emblem for VidyaMitra AI.
 * Uses unique per-instance SVG gradient IDs so multiple icons on screen never collide.
 */
export const VidyaMitraLogoMark: React.FC<{
  px?: number;
  className?: string;
  animated?: boolean;
}> = ({ px = 28, className = '', animated = false }) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `vm-spark-grad-${uid}`;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${animated ? 'vm-logo-spark' : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4c8df6" />
          <stop offset="52%" stopColor="#9b72cb" />
          <stop offset="100%" stopColor="#d96570" />
        </linearGradient>
      </defs>
      <path
        d="M16 2C16.65 9.85 22.15 15.35 30 16C22.15 16.65 16.65 22.15 16 30C15.35 22.15 9.85 16.65 2 16C9.85 15.35 15.35 9.85 16 2Z"
        fill={`url(#${gradId})`}
      />
      <circle cx="25.5" cy="6.5" r="1.6" fill={`url(#${gradId})`} opacity="0.85" />
    </svg>
  );
};

export const VidyaMitraLogo: React.FC<VidyaMitraLogoProps> = ({
  size = 'md',
  showWordmark = true,
  showTagline = false,
  className = '',
  animated = false,
}) => {
  const px = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <VidyaMitraLogoMark px={px} animated={animated} />

      {showWordmark && (
        <div className="flex flex-col justify-center leading-tight">
          <div
            className="font-semibold tracking-tight flex items-center gap-1.5"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize:
                size === 'xl'
                  ? '26px'
                  : size === 'lg'
                    ? '21px'
                    : size === 'sm'
                      ? '16px'
                      : '18px',
              color: 'var(--text-primary)',
            }}
          >
            <span>VidyaMitra</span>
          </div>
          {showTagline && (
            <span
              className="text-[11.5px] font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              Personal Visual AI Tutor
            </span>
          )}
        </div>
      )}
    </div>
  );
};
