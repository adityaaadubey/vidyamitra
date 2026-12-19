import React from 'react';

export type PixelAvatarId = 'owl' | 'fox' | 'cat' | 'robot' | 'peacock' | 'astra';

export interface PixelAvatarOption {
  id: PixelAvatarId;
  name: string;
  role: string;
}

export const PIXEL_AVATARS: PixelAvatarOption[] = [
  { id: 'owl', name: 'GYAN OWL', role: 'Deep Thinker' },
  { id: 'fox', name: 'TARA FOX', role: 'Quick Solver' },
  { id: 'cat', name: 'KAVI CAT', role: 'Curious Coder' },
  { id: 'robot', name: 'MITRA BOT', role: 'STEM Builder' },
  { id: 'peacock', name: 'MAYUR', role: 'Creative Mind' },
  { id: 'astra', name: 'ASTRA', role: 'Space Explorer' },
];

interface PixelAvatarProps {
  avatarId?: string;
  size?: number;
  animated?: boolean;
  className?: string;
  label?: string;
}

/**
 * Animated pixel-art character PFP avatars rendered with CSS variables only.
 * Uses crispEdges 16x16 pixel grids + CSS bob/blink animations (automatically
 * disabled under prefers-reduced-motion).
 */
export const PixelAvatar: React.FC<PixelAvatarProps> = ({
  avatarId = 'owl',
  size = 40,
  animated = true,
  className = '',
  label,
}) => {
  const safeId: PixelAvatarId = PIXEL_AVATARS.some((a) => a.id === avatarId)
    ? (avatarId as PixelAvatarId)
    : 'owl';

  const animClass = animated ? 'vm-avatar-bob' : '';
  const blinkClass = animated ? 'vm-avatar-blink' : '';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden rounded-full ${className}`}
      style={{
        width: size,
        height: size,
        background: 'var(--card)',
        border: '1.5px solid var(--border-strong)',
      }}
      aria-label={label || PIXEL_AVATARS.find((a) => a.id === safeId)?.name}
      role="img"
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Subtle pixel backdrop */}
        <rect width="16" height="16" fill="var(--pill)" />
        <rect x="0" y="13" width="16" height="3" fill="var(--selected)" />

        <g className={animClass}>
          {safeId === 'owl' && (
            <>
              {/* Ears */}
              <rect x="3" y="2" width="2" height="2" fill="var(--accent-purple)" />
              <rect x="11" y="2" width="2" height="2" fill="var(--accent-purple)" />
              {/* Head & body */}
              <rect x="3" y="4" width="10" height="9" fill="var(--accent-purple)" />
              <rect x="4" y="9" width="8" height="4" fill="var(--secondary)" />
              {/* Eyes ring */}
              <rect x="4" y="5" width="3" height="3" fill="var(--text-primary)" />
              <rect x="9" y="5" width="3" height="3" fill="var(--text-primary)" />
              {/* Pupils (blink) */}
              <g className={blinkClass}>
                <rect x="5" y="6" width="1" height="1" fill="var(--page)" />
                <rect x="10" y="6" width="1" height="1" fill="var(--page)" />
              </g>
              {/* Beak */}
              <rect x="7" y="7" width="2" height="2" fill="var(--gold)" />
              {/* Feet */}
              <rect x="5" y="13" width="2" height="1" fill="var(--coral)" />
              <rect x="9" y="13" width="2" height="1" fill="var(--coral)" />
            </>
          )}

          {safeId === 'fox' && (
            <>
              {/* Ears */}
              <rect x="2" y="2" width="3" height="3" fill="var(--coral)" />
              <rect x="11" y="2" width="3" height="3" fill="var(--coral)" />
              <rect x="3" y="3" width="1" height="1" fill="var(--gold)" />
              <rect x="12" y="3" width="1" height="1" fill="var(--gold)" />
              {/* Head */}
              <rect x="2" y="5" width="12" height="5" fill="var(--coral)" />
              <rect x="3" y="10" width="10" height="3" fill="var(--coral)" />
              {/* White cheeks */}
              <rect x="3" y="8" width="4" height="3" fill="var(--text-primary)" />
              <rect x="9" y="8" width="4" height="3" fill="var(--text-primary)" />
              <rect x="6" y="10" width="4" height="3" fill="var(--text-primary)" />
              {/* Eyes */}
              <g className={blinkClass}>
                <rect x="4" y="6" width="2" height="2" fill="var(--page)" />
                <rect x="10" y="6" width="2" height="2" fill="var(--page)" />
                <rect x="5" y="6" width="1" height="1" fill="var(--gold)" />
                <rect x="11" y="6" width="1" height="1" fill="var(--gold)" />
              </g>
              {/* Nose */}
              <rect x="7" y="9" width="2" height="1" fill="var(--page)" />
              {/* Scarf */}
              <rect x="4" y="13" width="8" height="2" fill="var(--cyan)" />
            </>
          )}

          {safeId === 'cat' && (
            <>
              {/* Ears */}
              <rect x="3" y="2" width="2" height="3" fill="var(--text-primary)" />
              <rect x="11" y="2" width="2" height="3" fill="var(--text-primary)" />
              <rect x="4" y="3" width="1" height="2" fill="var(--coral)" />
              <rect x="11" y="3" width="1" height="2" fill="var(--coral)" />
              {/* Head */}
              <rect x="3" y="4" width="10" height="8" fill="var(--text-primary)" />
              {/* Glasses frame */}
              <rect x="3" y="6" width="4" height="3" fill="var(--accent-purple)" />
              <rect x="9" y="6" width="4" height="3" fill="var(--accent-purple)" />
              <rect x="7" y="7" width="2" height="1" fill="var(--accent-purple)" />
              {/* Eyes inside glasses */}
              <g className={blinkClass}>
                <rect x="4" y="7" width="2" height="1" fill="var(--cyan)" />
                <rect x="10" y="7" width="2" height="1" fill="var(--cyan)" />
              </g>
              {/* Nose + mouth */}
              <rect x="7" y="9" width="2" height="1" fill="var(--coral)" />
              {/* Hoodie */}
              <rect x="4" y="12" width="8" height="3" fill="var(--gold)" />
              <rect x="7" y="12" width="2" height="3" fill="var(--coral)" />
            </>
          )}

          {safeId === 'robot' && (
            <>
              {/* Antenna */}
              <rect x="7" y="1" width="2" height="2" fill="var(--coral)" />
              <rect x="7" y="3" width="2" height="1" fill="var(--border-strong)" />
              {/* Metal head */}
              <rect x="3" y="4" width="10" height="7" fill="var(--cyan)" />
              <rect x="2" y="6" width="1" height="3" fill="var(--gold)" />
              <rect x="13" y="6" width="1" height="3" fill="var(--gold)" />
              {/* Visor */}
              <rect x="4" y="5" width="8" height="4" fill="var(--page)" />
              <g className={blinkClass}>
                <rect x="5" y="6" width="2" height="2" fill="var(--success)" />
                <rect x="9" y="6" width="2" height="2" fill="var(--success)" />
              </g>
              {/* Mouth grill */}
              <rect x="6" y="10" width="4" height="1" fill="var(--page)" />
              {/* Chest */}
              <rect x="4" y="12" width="8" height="3" fill="var(--accent-purple)" />
              <rect x="7" y="13" width="2" height="1" fill="var(--gold)" />
            </>
          )}

          {safeId === 'peacock' && (
            <>
              {/* Crest feathers */}
              <rect x="6" y="1" width="1" height="2" fill="var(--success)" />
              <rect x="9" y="1" width="1" height="2" fill="var(--cyan)" />
              <rect x="7" y="2" width="2" height="2" fill="var(--gold)" />
              {/* Fan glow */}
              <rect x="2" y="4" width="12" height="7" fill="var(--success)" />
              <rect x="3" y="5" width="1" height="1" fill="var(--gold)" />
              <rect x="12" y="5" width="1" height="1" fill="var(--gold)" />
              {/* Face */}
              <rect x="5" y="4" width="6" height="8" fill="var(--cyan)" />
              <g className={blinkClass}>
                <rect x="6" y="6" width="1" height="2" fill="var(--page)" />
                <rect x="9" y="6" width="1" height="2" fill="var(--page)" />
              </g>
              {/* Beak */}
              <rect x="7" y="8" width="2" height="2" fill="var(--gold)" />
              {/* Collar */}
              <rect x="4" y="12" width="8" height="3" fill="var(--accent-purple)" />
            </>
          )}

          {safeId === 'astra' && (
            <>
              {/* Helmet outer */}
              <rect x="3" y="2" width="10" height="10" fill="var(--text-primary)" />
              {/* Visor dome */}
              <rect x="4" y="4" width="8" height="5" fill="var(--page)" />
              {/* Star eyes */}
              <g className={blinkClass}>
                <rect x="5" y="6" width="2" height="1" fill="var(--gold)" />
                <rect x="9" y="6" width="2" height="1" fill="var(--gold)" />
              </g>
              {/* Visor highlight */}
              <rect x="10" y="4" width="1" height="1" fill="var(--cyan)" />
              {/* Suit badge */}
              <rect x="3" y="12" width="10" height="3" fill="var(--coral)" />
              <rect x="7" y="13" width="2" height="1" fill="var(--gold)" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
};
