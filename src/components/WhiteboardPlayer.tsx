import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types/app';
import type {
  WhiteboardElement,
  WhiteboardPaletteKey,
  WhiteboardScene,
} from '../types/whiteboard';
import {
  WB_HEIGHT,
  WB_WIDTH,
  buildArcSvgPath,
  estimateElementLength,
  sampleElementAtProgress,
} from '../utils/whiteboardEngine';
import { speakText, stopSpeech } from '../utils/speech';

interface WhiteboardPlayerProps {
  scene: WhiteboardScene;
  language: Language;
  autoPlay?: boolean;
  voiceRate?: number;
  compact?: boolean;
  onSaveWhiteboard?: (scene: WhiteboardScene) => void;
}

const TOKEN_PALETTE: Record<WhiteboardPaletteKey, string> = {
  ink: 'var(--wb-ink)',
  forest: 'var(--wb-forest)',
  terracotta: 'var(--wb-terracotta)',
  blue: 'var(--wb-blue)',
  amber: 'var(--wb-amber)',
  muted: 'var(--wb-muted)',
};

const TOKEN_FILLS: Record<string, string> = {
  forest_soft: 'var(--wb-fill-forest)',
  terracotta_soft: 'var(--wb-fill-terracotta)',
  blue_soft: 'var(--wb-fill-blue)',
  amber_soft: 'var(--wb-fill-amber)',
  none: 'none',
};

function resolveFill(rawFill: string | undefined): string {
  if (!rawFill || rawFill === 'none' || rawFill === 'transparent') return 'none';
  if (TOKEN_FILLS[rawFill]) return TOKEN_FILLS[rawFill];
  if (/^var\(/i.test(rawFill)) return rawFill;
  return 'none';
}

/**
 * Pixel-terminal wooden pencil cursor anchored so the graphite tip sits at (0, 0).
 * Uses theme tokens so it stays crisp on both Dusk dark and Cream Phosphor light boards.
 */
function PencilCursor({ x, y, drawing }: { x: number; y: number; drawing: boolean }) {
  return (
    <g
      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${drawing ? -34 : -24}) scale(1.12)`}
      pointerEvents="none"
    >
      {/* Contact mark */}
      <rect x={-1} y={1} width={6} height={3} fill="var(--text-primary)" opacity={0.35} />
      {/* Graphite tip */}
      <polygon points="0,0 6,-3 6,3" fill="var(--text-primary)" />
      {/* Sharpened wood cone */}
      <polygon
        points="6,-3 17,-7 17,7 6,3"
        fill="var(--card-hover)"
        stroke="var(--border-strong)"
        strokeWidth={1.2}
      />
      {/* Cedar barrel */}
      <rect
        x={17}
        y={-7}
        width={54}
        height={14}
        fill="var(--gold)"
        stroke="var(--border-strong)"
        strokeWidth={1.2}
      />
      {/* Highlight strip */}
      <rect x={17} y={-2.5} width={54} height={4.5} fill="var(--text-primary)" opacity={0.28} />
      {/* Ferrule */}
      <rect
        x={71}
        y={-7.5}
        width={10}
        height={15}
        fill="var(--cyan)"
        stroke="var(--border-strong)"
        strokeWidth={1.2}
      />
      {/* Eraser */}
      <rect
        x={81}
        y={-6.5}
        width={12}
        height={13}
        fill="var(--coral)"
        stroke="var(--border-strong)"
        strokeWidth={1.2}
      />
    </g>
  );
}

function renderWhiteboardElement(el: WhiteboardElement, key: string, progress: number) {
  if (progress <= 0) return null;
  const stroke = TOKEN_PALETTE[el.color ?? 'ink'];
  const sw = el.strokeWidth ?? 2.6;
  const len = estimateElementLength(el);
  const clamped = Math.max(0, Math.min(1, progress));
  const dashStyle = el.dashed
    ? {
        strokeDasharray: clamped >= 0.99 ? '8 6' : `${(len * clamped).toFixed(1)} ${len.toFixed(1)}`,
      }
    : clamped >= 0.99
      ? undefined
      : {
          strokeDasharray: `${len.toFixed(1)}`,
          strokeDashoffset: `${(len * (1 - clamped)).toFixed(1)}`,
        };
  const fillColor = resolveFill(el.fill);
  const fillOpacity = fillColor === 'none' ? 0 : clamped > 0.68 ? (clamped - 0.68) / 0.32 : 0;

  switch (el.type) {
    case 'circle':
      return (
        <g key={key}>
          <circle
            cx={el.cx}
            cy={el.cy}
            r={el.r}
            fill={fillColor}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
            style={dashStyle}
          />
          {el.label && clamped > 0.85 && (
            <text
              x={el.cx}
              y={el.cy + 5}
              textAnchor="middle"
              fill={stroke}
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-mono-ui)"
            >
              {el.label}
            </text>
          )}
        </g>
      );

    case 'arc': {
      const d = buildArcSvgPath(el.cx, el.cy, el.r, el.startDeg, el.endDeg);
      return (
        <path
          key={key}
          d={d}
          fill="none"
          stroke={stroke}
          strokeWidth={sw}
          style={dashStyle}
        />
      );
    }

    case 'line':
      return (
        <g key={key}>
          <line
            x1={el.x1}
            y1={el.y1}
            x2={el.x2}
            y2={el.y2}
            stroke={stroke}
            strokeWidth={sw}
            style={dashStyle}
          />
          {el.label && clamped > 0.85 && (
            <text
              x={(el.x1 + el.x2) / 2}
              y={(el.y1 + el.y2) / 2 - 9}
              textAnchor="middle"
              fill={stroke}
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-mono-ui)"
            >
              {el.label}
            </text>
          )}
        </g>
      );

    case 'arrow': {
      const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
      const head = 11;
      const hx1 = el.x2 - head * Math.cos(angle - Math.PI / 6);
      const hy1 = el.y2 - head * Math.sin(angle - Math.PI / 6);
      const hx2 = el.x2 - head * Math.cos(angle + Math.PI / 6);
      const hy2 = el.y2 - head * Math.sin(angle + Math.PI / 6);
      return (
        <g key={key}>
          <line
            x1={el.x1}
            y1={el.y1}
            x2={el.x2}
            y2={el.y2}
            stroke={stroke}
            strokeWidth={sw}
            style={dashStyle}
          />
          {clamped > 0.88 && (
            <polyline
              points={`${hx1.toFixed(1)},${hy1.toFixed(1)} ${el.x2.toFixed(1)},${el.y2.toFixed(1)} ${hx2.toFixed(1)},${hy2.toFixed(1)}`}
              fill="none"
              stroke={stroke}
              strokeWidth={sw}
            />
          )}
          {el.label && clamped > 0.85 && (
            <text
              x={(el.x1 + el.x2) / 2}
              y={(el.y1 + el.y2) / 2 - 10}
              textAnchor="middle"
              fill={stroke}
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-mono-ui)"
            >
              {el.label}
            </text>
          )}
        </g>
      );
    }

    case 'rect':
      return (
        <g key={key}>
          <rect
            x={el.x}
            y={el.y}
            width={el.w}
            height={el.h}
            fill={fillColor}
            fillOpacity={fillOpacity}
            stroke={stroke}
            strokeWidth={sw}
            style={dashStyle}
          />
          {el.label && clamped > 0.85 && (
            <text
              x={el.x + el.w / 2}
              y={el.y + el.h / 2 + 5}
              textAnchor="middle"
              fill={stroke}
              fontSize={13.5}
              fontWeight={700}
              fontFamily="var(--font-mono-ui)"
            >
              {el.label}
            </text>
          )}
        </g>
      );

    case 'polygon': {
      const ptsStr = el.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      return (
        <polygon
          key={key}
          points={ptsStr}
          fill={fillColor}
          fillOpacity={fillOpacity}
          stroke={stroke}
          strokeWidth={sw}
          style={dashStyle}
        />
      );
    }

    case 'curve': {
      const ptsStr = el.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      return (
        <polyline
          key={key}
          points={ptsStr}
          fill="none"
          stroke={stroke}
          strokeWidth={sw}
          style={dashStyle}
        />
      );
    }

    case 'point':
      return (
        <g key={key} opacity={Math.min(1, clamped * 1.4)}>
          <rect
            x={el.x - 5 * Math.min(1, clamped * 1.2)}
            y={el.y - 5 * Math.min(1, clamped * 1.2)}
            width={10 * Math.min(1, clamped * 1.2)}
            height={10 * Math.min(1, clamped * 1.2)}
            fill={stroke}
            stroke="var(--wb-bg)"
            strokeWidth={2}
          />
          {el.label && (
            <text
              x={el.x}
              y={el.y + 22}
              textAnchor="middle"
              fill={stroke}
              fontSize={13}
              fontWeight={700}
              fontFamily="var(--font-mono-ui)"
            >
              {el.label}
            </text>
          )}
        </g>
      );

    case 'text': {
      const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
      const sz = el.size ?? 15;
      const clipWidth = Math.max(0, el.text.length * (sz * 0.85) * clamped);
      const startX =
        el.align === 'center'
          ? el.x - el.text.length * (sz * 0.43)
          : el.align === 'right'
            ? el.x - el.text.length * (sz * 0.85)
            : el.x - 4;
      const clipId = `wb-clip-${key}`;
      return (
        <g key={key} opacity={clamped > 0.02 ? 1 : 0}>
          <defs>
            <clipPath id={clipId}>
              <rect x={startX} y={el.y - sz - 8} width={clipWidth + 24} height={sz + 22} />
            </clipPath>
          </defs>
          <text
            x={el.x}
            y={el.y}
            textAnchor={anchor}
            fill={stroke}
            fontSize={sz}
            fontWeight={el.bold ? 700 : 500}
            fontFamily="var(--font-mono-ui)"
            clipPath={clamped >= 0.99 ? undefined : `url(#${clipId})`}
          >
            {el.text}
          </text>
        </g>
      );
    }

    case 'formula': {
      const anchor = el.align === 'center' ? 'middle' : el.align === 'right' ? 'end' : 'start';
      const size = el.size ?? 17;
      const clipWidth = Math.max(0, el.text.length * (size * 0.76) * clamped);
      const startX =
        el.align === 'center'
          ? el.x - el.text.length * (size * 0.38)
          : el.align === 'right'
            ? el.x - el.text.length * (size * 0.76)
            : el.x - 4;
      const clipId = `wb-fclip-${key}`;
      return (
        <g key={key} opacity={clamped > 0.02 ? 1 : 0}>
          <defs>
            <clipPath id={clipId}>
              <rect x={startX} y={el.y - size - 8} width={clipWidth + 18} height={size + 22} />
            </clipPath>
          </defs>
          <text
            x={el.x}
            y={el.y}
            textAnchor={anchor}
            fill={stroke}
            fontSize={size}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
            clipPath={clamped >= 0.99 ? undefined : `url(#${clipId})`}
          >
            {el.text}
          </text>
        </g>
      );
    }
  }
}

export function WhiteboardPlayer({
  scene,
  language,
  autoPlay = true,
  voiceRate = 0.95,
  compact = false,
  onSaveWhiteboard,
}: WhiteboardPlayerProps) {
  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const totalSteps = scene.steps.length;
  const [stepIdx, setStepIdx] = useState(0);
  const [stepProgress, setStepProgress] = useState(reducedMotion ? 1 : 0);
  const [playing, setPlaying] = useState(autoPlay && !reducedMotion);
  const [speed, setSpeed] = useState(1);
  const [speaking, setSpeaking] = useState(false);

  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);
  const pauseHoldRef = useRef<number>(0);

  useEffect(() => {
    setStepIdx(0);
    setStepProgress(reducedMotion ? 1 : 0);
    setPlaying(autoPlay && !reducedMotion);
    pauseHoldRef.current = 0;
    lastTimeRef.current = null;
  }, [scene, autoPlay, reducedMotion]);

  useEffect(() => {
    return () => {
      stopSpeech();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const currentStep = scene.steps[Math.min(stepIdx, totalSteps - 1)];

  useEffect(() => {
    if (!playing || !currentStep) {
      lastTimeRef.current = null;
      return;
    }

    const baseDurationMs = Math.max(1700, Math.min(4200, currentStep.elements.length * 680));

    const tick = (ts: number) => {
      if (lastTimeRef.current == null) lastTimeRef.current = ts;
      const dt = Math.min(100, ts - lastTimeRef.current);
      lastTimeRef.current = ts;

      setStepProgress((prev) => {
        if (prev < 1) {
          const next = Math.min(1, prev + (dt * speed) / baseDurationMs);
          if (next >= 1) pauseHoldRef.current = 0;
          return next;
        }
        pauseHoldRef.current += dt * speed;
        if (pauseHoldRef.current >= 950) {
          pauseHoldRef.current = 0;
          if (stepIdx < totalSteps - 1) {
            setStepIdx((s) => s + 1);
            return 0;
          }
          setPlaying(false);
          return 1;
        }
        return 1;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, stepIdx, speed, totalSteps, currentStep]);

  const activeCount = currentStep?.elements.length ?? 1;
  const activePos = useMemo(() => {
    if (!currentStep || reducedMotion || stepProgress <= 0 || stepProgress >= 0.995) {
      return null;
    }
    const scaled = stepProgress * activeCount;
    const idx = Math.min(activeCount - 1, Math.floor(scaled));
    const localT = Math.max(0, Math.min(1, scaled - idx));
    const el = currentStep.elements[idx];
    return sampleElementAtProgress(el, localT);
  }, [currentStep, activeCount, stepProgress, reducedMotion]);

  const handleTogglePlay = () => {
    if (playing) {
      setPlaying(false);
    } else {
      if (stepIdx >= totalSteps - 1 && stepProgress >= 1) {
        setStepIdx(0);
        setStepProgress(0);
      }
      setPlaying(true);
    }
  };

  const handleReplay = () => {
    pauseHoldRef.current = 0;
    lastTimeRef.current = null;
    setStepIdx(0);
    setStepProgress(0);
    setPlaying(true);
  };

  const handleJumpStep = (target: number) => {
    const safe = Math.max(0, Math.min(totalSteps - 1, target));
    pauseHoldRef.current = 0;
    lastTimeRef.current = null;
    setStepIdx(safe);
    setStepProgress(reducedMotion ? 1 : 0);
    setPlaying(!reducedMotion);
  };

  const handleReadStep = () => {
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }
    if (!currentStep) return;
    setSpeaking(true);
    speakText(`${currentStep.title}. ${currentStep.caption}`, language, voiceRate, () => {
      setSpeaking(false);
    });
  };

  const overallPct = Math.round(((stepIdx + stepProgress) / Math.max(1, totalSteps)) * 100);

  return (
    <div className="pt-card overflow-hidden">
      {/* Header */}
      <div
        className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
        style={{
          background: 'var(--panel)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div className="min-w-0">
          <h3
            className="text-[13.5px] font-semibold truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {scene.title}
          </h3>
          <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {scene.subject} · Step {stepIdx + 1} of {totalSteps}
          </p>
        </div>

        <div className="flex items-center gap-1">
          {([0.5, 1, 1.5, 2] as const).map((s) => {
            const active = speed === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setSpeed(s)}
                className={`gemini-chip h-7 px-2.5 text-xs tabular-nums ${
                  active ? 'gemini-chip-active' : ''
                }`}
              >
                {s}×
              </button>
            );
          })}
          {onSaveWhiteboard && (
            <button
              type="button"
              onClick={() => onSaveWhiteboard(scene)}
              title="Save whiteboard to Vault"
              aria-label="Save whiteboard to Vault"
              className="gemini-icon-btn gemini-icon-btn-sm ml-1"
            >
              <BookmarkPlus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Drafting SVG Whiteboard Stage */}
      <div
        className="relative"
        style={{
          background: 'var(--wb-bg)',
          borderBottom: '2px solid var(--border)',
        }}
      >
        <svg
          viewBox={`0 0 ${WB_WIDTH} ${WB_HEIGHT}`}
          className={`w-full block ${compact ? 'max-h-[340px]' : 'max-h-[430px]'}`}
          role="img"
          aria-label={`${scene.title} animated whiteboard step ${stepIdx + 1}`}
        >
          <defs>
            <pattern id="wb-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <rect x="2" y="2" width="2" height="2" fill="var(--wb-grid)" />
            </pattern>
          </defs>
          <rect x="0" y="0" width={WB_WIDTH} height={WB_HEIGHT} fill="url(#wb-dot-grid)" />

          {scene.steps.slice(0, stepIdx).map((st, sIdx) =>
            st.elements.map((el, eIdx) =>
              renderWhiteboardElement(el, `done-${sIdx}-${eIdx}`, 1)
            )
          )}

          {currentStep?.elements.map((el, eIdx) => {
            const localT = stepProgress * activeCount - eIdx;
            return renderWhiteboardElement(
              el,
              `cur-${stepIdx}-${eIdx}`,
              Math.max(0, Math.min(1, localT))
            );
          })}

          {activePos && <PencilCursor x={activePos.x} y={activePos.y} drawing={playing} />}
        </svg>

        {/* Bottom progress bar */}
        <div className="h-1.5 w-full" style={{ background: 'var(--input)' }}>
          <div
            className="h-full transition-all duration-100"
            style={{
              width: `${overallPct}%`,
              background: 'var(--accent)',
            }}
          />
        </div>
      </div>

      {/* Step Caption & Controls */}
      <div className="p-4 space-y-3" style={{ background: 'var(--card)' }}>
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <p
              className="text-[13.5px] font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentStep?.title}
            </p>
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {currentStep?.caption}
            </p>
          </div>
          {currentStep?.formula && (
            <div
              className="px-3 py-1.5 rounded-xl text-xs font-semibold tabular-nums shrink-0"
              style={{
                background: 'var(--code)',
                color: 'var(--accent)',
                border: '1px solid var(--border-strong)',
                fontFamily: 'var(--font-mono-ui)',
              }}
            >
              {currentStep.formula}
            </div>
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2.5"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleTogglePlay}
              className="pt-btn pt-btn-primary px-3.5 py-1.5 text-xs"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>
                {playing ? 'Pause' : stepProgress >= 1 && stepIdx >= totalSteps - 1 ? 'Replay' : 'Play'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleJumpStep(stepIdx - 1)}
              disabled={stepIdx === 0}
              aria-label="Previous step"
              title="Previous step"
              className="gemini-icon-btn gemini-icon-btn-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleJumpStep(stepIdx + 1)}
              disabled={stepIdx >= totalSteps - 1}
              aria-label="Next step"
              title="Next step"
              className="gemini-icon-btn gemini-icon-btn-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReplay}
              aria-label="Reset animation"
              title="Reset animation"
              className="gemini-icon-btn gemini-icon-btn-sm"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleReadStep}
            className="gemini-chip h-8 px-3 text-xs"
          >
            {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{speaking ? 'Stop' : 'Listen'}</span>
          </button>
        </div>

        {/* Clickable step tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {scene.steps.map((st, idx) => {
            const active = idx === stepIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleJumpStep(idx)}
                className={`gemini-chip h-7 px-3 text-xs ${
                  active ? 'gemini-chip-active' : ''
                }`}
              >
                <span>
                  {idx + 1}. {st.title.replace(/^\d+\.\s*/, '').slice(0, 18)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
