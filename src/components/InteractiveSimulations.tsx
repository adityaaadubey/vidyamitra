import { useEffect, useRef, useState } from 'react';
import { Pencil, Pause, Play } from 'lucide-react';
import type { Language } from '../types/app';
import type {
  CircleGivenMode,
  SimulationKind,
  WhiteboardScene,
} from '../types/whiteboard';
import {
  buildCircleRadiusScene,
  buildOhmsLawScene,
  buildPendulumScene,
  buildPythagorasScene,
  buildQuadraticScene,
} from '../utils/whiteboardEngine';

interface InteractiveSimulationsProps {
  initialKind: SimulationKind;
  language: Language;
  onAnimateScene?: (scene: WhiteboardScene) => void;
}

const SIM_OPTIONS: Array<{ id: SimulationKind; label: string }> = [
  { id: 'circle_radius', label: 'CIRCLE & RADIUS' },
  { id: 'pythagoras', label: 'PYTHAGORAS' },
  { id: 'quadratic', label: 'PARABOLA' },
  { id: 'ohms_law', label: "OHM'S LAW" },
  { id: 'pendulum', label: 'PENDULUM' },
];

export function InteractiveSimulations({
  initialKind,
  language,
  onAnimateScene,
}: InteractiveSimulationsProps) {
  const [kind, setKind] = useState<SimulationKind>(initialKind);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  return (
    <div className="pt-card overflow-hidden">
      <div
        className="px-3.5 py-2.5 flex items-center gap-1.5 overflow-x-auto"
        style={{
          background: 'var(--panel)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {SIM_OPTIONS.map((opt) => {
          const active = kind === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKind(opt.id)}
              className={`gemini-chip h-8 px-3 text-xs ${active ? 'gemini-chip-active' : ''}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="p-3.5" style={{ background: 'var(--card)' }}>
        {kind === 'circle_radius' && (
          <CircleRadiusSim language={language} onAnimateScene={onAnimateScene} />
        )}
        {kind === 'pythagoras' && (
          <PythagorasSim onAnimateScene={onAnimateScene} />
        )}
        {kind === 'quadratic' && <QuadraticSim onAnimateScene={onAnimateScene} />}
        {kind === 'ohms_law' && <OhmsLawSim language={language} onAnimateScene={onAnimateScene} />}
        {kind === 'pendulum' && <PendulumSim onAnimateScene={onAnimateScene} />}
      </div>
    </div>
  );
}

function CircleRadiusSim({
  language,
  onAnimateScene,
}: {
  language: Language;
  onAnimateScene?: (scene: WhiteboardScene) => void;
}) {
  const [given, setGiven] = useState<CircleGivenMode>('diameter');
  const [radius, setRadius] = useState(5);

  const d = +(radius * 2).toFixed(2);
  const C = +(2 * Math.PI * radius).toFixed(2);
  const A = +(Math.PI * radius * radius).toFixed(2);

  const rPx = Math.round(38 + (radius / 12) * 74);
  const cx = 175;
  const cy = 148;

  return (
    <div className="space-y-3.5">
      <div
        className="p-2.5"
        style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}
      >
        <svg viewBox="0 0 560 296" className="w-full block" role="img" aria-label="Interactive circle radius simulation">
          <circle
            cx={cx}
            cy={cy}
            r={rPx}
            fill="var(--wb-fill-forest)"
            stroke="var(--wb-forest)"
            strokeWidth={3}
          />
          <line
            x1={cx - rPx}
            y1={cy}
            x2={cx}
            y2={cy}
            stroke="var(--wb-blue)"
            strokeWidth={2.5}
            strokeDasharray="6 4"
          />
          <line
            x1={cx}
            y1={cy}
            x2={cx + rPx}
            y2={cy}
            stroke="var(--wb-terracotta)"
            strokeWidth={3.5}
          />
          <rect x={cx - 4} y={cy - 4} width={8} height={8} fill="var(--wb-forest)" />
          <rect x={cx + rPx - 4} y={cy - 4} width={8} height={8} fill="var(--wb-terracotta)" />
          <rect x={cx - rPx - 4} y={cy - 4} width={8} height={8} fill="var(--wb-blue)" />

          <text
            x={cx + rPx / 2}
            y={cy - 10}
            textAnchor="middle"
            fill="var(--wb-terracotta)"
            fontSize={13}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            r = {radius} cm
          </text>
          <text
            x={cx}
            y={cy + 20}
            textAnchor="middle"
            fill="var(--wb-forest)"
            fontSize={12}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            O
          </text>
          <text
            x={cx}
            y={cy + rPx + 22}
            textAnchor="middle"
            fill="var(--wb-blue)"
            fontSize={12}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            d = 2r = {d} cm
          </text>

          <text x={320} y={76} fill="var(--wb-ink)" fontSize={12.5} fontWeight={700} fontFamily="var(--font-mono-ui)">
            CIRCUMFERENCE (C = π × d)
          </text>
          <rect x={320} y={92} width={210} height={14} fill="var(--panel)" stroke="var(--border)" />
          <rect
            x={320}
            y={92}
            width={Math.max(18, Math.round((C / (2 * Math.PI * 12)) * 210))}
            height={14}
            fill="var(--wb-forest)"
          />
          <text x={320} y={124} fill="var(--wb-forest)" fontSize={12} fontWeight={700} fontFamily="var(--font-mono-ui)">
            C = {C} cm
          </text>

          <rect x={320} y={148} width={210} height={12} fill="var(--panel)" stroke="var(--border)" />
          <rect
            x={320}
            y={148}
            width={Math.max(6, Math.round((d / (2 * Math.PI * 12)) * 210))}
            height={12}
            fill="var(--wb-blue)"
          />
          <text x={320} y={178} fill="var(--wb-blue)" fontSize={12} fontWeight={700} fontFamily="var(--font-mono-ui)">
            d = {d} cm (C ÷ d ≈ 3.1416)
          </text>

          <text x={320} y={218} fill="var(--wb-ink)" fontSize={12.5} fontWeight={700} fontFamily="var(--font-mono-ui)">
            AREA INSIDE CIRCLE
          </text>
          <text x={320} y={244} fill="var(--wb-terracotta)" fontSize={18} fontWeight={700} fontFamily="var(--font-mono-ui)">
            A = {A} cm²
          </text>
        </svg>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <p className="pt-label">Find Radius From:</p>
          <div className="flex flex-wrap gap-1.5">
            {(['diameter', 'circumference', 'area', 'radius'] as CircleGivenMode[]).map((m) => {
              const active = given === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setGiven(m)}
                  className={`gemini-chip h-8 px-3 text-xs capitalize ${
                    active ? 'gemini-chip-active' : ''
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-[11.5px] font-bold uppercase">
            <span style={{ color: 'var(--text-primary)' }}>RADIUS (r)</span>
            <span className="tabular-nums" style={{ color: 'var(--coral)' }}>
              {radius} CM
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={12}
            step={0.5}
            value={radius}
            onChange={(e) => setRadius(Number(e.target.value))}
            className="w-full"
            style={{ accentColor: 'var(--coral)' }}
          />
        </label>

        <div
          className="p-3 space-y-2.5"
          style={{ background: 'var(--code)', border: '2px solid var(--border)' }}
        >
          <div className="text-[12px] font-bold tabular-nums" style={{ color: 'var(--gold)' }}>
            {given === 'diameter' && `r = d / 2 = ${d} / 2 = ${radius} cm`}
            {given === 'circumference' && `r = C / (2π) = ${C} / 6.283 = ${radius} cm`}
            {given === 'area' && `r = √(A / π) = √(${A} / 3.142) = ${radius} cm`}
            {given === 'radius' && `d = ${d} cm · C = ${C} cm · A = ${A} cm²`}
          </div>
          {onAnimateScene && (
            <button
              type="button"
              onClick={() => onAnimateScene(buildCircleRadiusScene(radius, given, language))}
              className="pt-btn pt-btn-primary w-full justify-center text-[11px]"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>ANIMATE ON WHITEBOARD</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PythagorasSim({
  onAnimateScene,
}: {
  onAnimateScene?: (scene: WhiteboardScene) => void;
}) {
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const c = +Math.sqrt(a * a + b * b).toFixed(2);
  const scale = Math.min(22, Math.floor(105 / Math.max(a, b)));
  const x0 = 195;
  const y0 = 185;

  return (
    <div className="space-y-3.5">
      <div className="p-2.5" style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}>
        <svg viewBox="0 0 460 296" className="w-full block" role="img" aria-label="Interactive Pythagoras simulation">
          <rect
            x={x0}
            y={y0}
            width={a * scale}
            height={a * scale}
            fill="var(--wb-fill-blue)"
            stroke="var(--wb-blue)"
            strokeWidth={2}
          />
          <text
            x={x0 + (a * scale) / 2}
            y={y0 + (a * scale) / 2 + 5}
            textAnchor="middle"
            fill="var(--wb-blue)"
            fontSize={12}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            a²={a * a}
          </text>

          <rect
            x={x0 - b * scale}
            y={y0 - b * scale}
            width={b * scale}
            height={b * scale}
            fill="var(--wb-fill-terracotta)"
            stroke="var(--wb-terracotta)"
            strokeWidth={2}
          />
          <text
            x={x0 - (b * scale) / 2}
            y={y0 - (b * scale) / 2 + 5}
            textAnchor="middle"
            fill="var(--wb-terracotta)"
            fontSize={12}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            b²={b * b}
          </text>

          <polygon
            points={`${x0},${y0} ${x0 + a * scale},${y0} ${x0},${y0 - b * scale}`}
            fill="var(--wb-fill-forest)"
            stroke="var(--wb-forest)"
            strokeWidth={3}
          />
          <rect x={x0} y={y0 - 12} width={12} height={12} fill="none" stroke="var(--wb-forest)" strokeWidth={1.5} />
          <text
            x={x0 + (a * scale) / 2 + 16}
            y={y0 - (b * scale) / 2 - 4}
            fill="var(--wb-forest)"
            fontSize={14}
            fontWeight={700}
            fontFamily="var(--font-mono-ui)"
          >
            c = {c}
          </text>
        </svg>
      </div>

      <div className="space-y-3">
        <label className="block space-y-1">
          <div className="flex justify-between text-[11.5px] font-bold uppercase">
            <span>BASE (a)</span>
            <span className="tabular-nums" style={{ color: 'var(--cyan)' }}>{a}</span>
          </div>
          <input type="range" min={2} max={8} step={1} value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--cyan)' }} />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11.5px] font-bold uppercase">
            <span>HEIGHT (b)</span>
            <span className="tabular-nums" style={{ color: 'var(--coral)' }}>{b}</span>
          </div>
          <input type="range" min={2} max={8} step={1} value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--coral)' }} />
        </label>

        <div className="p-3 text-[12px] font-bold tabular-nums space-y-1" style={{ background: 'var(--code)', border: '2px solid var(--border)' }}>
          <p style={{ color: 'var(--text-primary)' }}>a² + b² = {a * a} + {b * b} = {a * a + b * b}</p>
          <p style={{ color: 'var(--gold)' }}>c = √{a * a + b * b} ≈ {c} units</p>
        </div>

        {onAnimateScene && (
          <button
            type="button"
            onClick={() => onAnimateScene(buildPythagorasScene(a, b))}
            className="pt-btn pt-btn-primary w-full justify-center text-[11px]"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>DRAW PROOF WITH PENCIL</span>
          </button>
        )}
      </div>
    </div>
  );
}

function QuadraticSim({
  onAnimateScene,
}: {
  onAnimateScene?: (scene: WhiteboardScene) => void;
}) {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-2);
  const [c, setC] = useState(-3);

  const w = 440;
  const h = 276;
  const toX = (x: number) => w / 2 + x * 28;
  const toY = (y: number) => h / 2 - y * 16;

  const pts: string[] = [];
  for (let x = -7; x <= 7; x += 0.25) {
    const y = a * x * x + b * x + c;
    if (y >= -10 && y <= 10) {
      pts.push(`${toX(x).toFixed(1)},${toY(y).toFixed(1)}`);
    }
  }

  const vx = a !== 0 ? -b / (2 * a) : 0;
  const vy = a * vx * vx + b * vx + c;
  const disc = b * b - 4 * a * c;
  const roots =
    a !== 0 && disc >= 0
      ? [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)]
      : [];

  return (
    <div className="space-y-3.5">
      <div className="p-2.5" style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}>
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full block" role="img" aria-label="Interactive quadratic parabola simulation">
          <line x1={20} y1={h / 2} x2={w - 20} y2={h / 2} stroke="var(--wb-muted)" strokeWidth={1.5} />
          <line x1={w / 2} y1={16} x2={w / 2} y2={h - 16} stroke="var(--wb-muted)" strokeWidth={1.5} />
          {a !== 0 && (
            <line
              x1={toX(vx)}
              y1={16}
              x2={toX(vx)}
              y2={h - 16}
              stroke="var(--wb-blue)"
              strokeWidth={1.4}
              strokeDasharray="5 5"
            />
          )}
          {pts.length > 1 && (
            <polyline points={pts.join(' ')} fill="none" stroke="var(--wb-forest)" strokeWidth={3} />
          )}
          {Math.abs(vy) < 9.5 && (
            <rect x={toX(vx) - 5} y={toY(vy) - 5} width={10} height={10} fill="var(--wb-terracotta)" />
          )}
          {roots.map((r, i) => (
            <rect key={i} x={toX(r) - 4.5} y={toY(0) - 4.5} width={9} height={9} fill="var(--wb-blue)" />
          ))}
        </svg>
      </div>

      <div className="space-y-2.5">
        <p className="text-[12.5px] font-bold tabular-nums" style={{ color: 'var(--gold)' }}>
          y = {a}x² {b >= 0 ? `+ ${b}` : `- ${Math.abs(b)}`}x {c >= 0 ? `+ ${c}` : `- ${Math.abs(c)}`}
        </p>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase"><span>A (WIDTH / FLIP)</span><span className="tabular-nums">{a}</span></div>
          <input type="range" min={-2} max={2} step={0.5} value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--gold)' }} />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase"><span>B (SHIFT)</span><span className="tabular-nums">{b}</span></div>
          <input type="range" min={-5} max={5} step={1} value={b} onChange={(e) => setB(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--cyan)' }} />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase"><span>C (INTERCEPT)</span><span className="tabular-nums">{c}</span></div>
          <input type="range" min={-6} max={6} step={1} value={c} onChange={(e) => setC(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--coral)' }} />
        </label>

        <div className="p-3 rounded-xl text-[12px] font-semibold tabular-nums space-y-1" style={{ background: 'var(--code)', border: '1px solid var(--border)' }}>
          <p>Vertex: ({vx.toFixed(2)}, {vy.toFixed(2)})</p>
          <p style={{ color: 'var(--cyan)' }}>
            Roots:{' '}
            {a === 0
              ? 'Linear line (a = 0)'
              : roots.length === 0
                ? 'No real roots (D < 0)'
                : roots.map((r) => r.toFixed(2)).join(', ')}
          </p>
        </div>

        {onAnimateScene && a !== 0 && (
          <button
            type="button"
            onClick={() => onAnimateScene(buildQuadraticScene(a, b, c))}
            className="pt-btn pt-btn-primary w-full justify-center text-xs"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Animate on Whiteboard</span>
          </button>
        )}
      </div>
    </div>
  );
}

function OhmsLawSim({
  language,
  onAnimateScene,
}: {
  language: Language;
  onAnimateScene?: (scene: WhiteboardScene) => void;
}) {
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(6);
  const [phase, setPhase] = useState(0);

  const current = +(voltage / resistance).toFixed(2);
  const power = +(voltage * current).toFixed(1);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPhase((p) => (p + dt * Math.min(2.4, current * 0.25)) % 1);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [current]);

  const pointOnLoop = (tRaw: number) => {
    const t = ((tRaw % 1) + 1) % 1;
    const w = 300;
    const h = 160;
    const perim = 2 * (w + h);
    const d = t * perim;
    if (d <= w) return { x: 80 + d, y: 60 };
    if (d <= w + h) return { x: 380, y: 60 + (d - w) };
    if (d <= 2 * w + h) return { x: 380 - (d - w - h), y: 220 };
    return { x: 80, y: 220 - (d - 2 * w - h) };
  };

  const glowOpacity = Math.min(0.95, 0.14 + power / 60);

  return (
    <div className="space-y-3.5">
      <div className="p-2.5" style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}>
        <svg viewBox="0 0 460 276" className="w-full block" role="img" aria-label="Interactive Ohm's law circuit simulation">
          <rect x={80} y={60} width={300} height={160} fill="none" stroke="var(--wb-forest)" strokeWidth={3.5} />

          {Array.from({ length: 12 }).map((_, i) => {
            const p = pointOnLoop(phase + i / 12);
            return <rect key={i} x={p.x - 4} y={p.y - 4} width={8} height={8} fill="var(--wb-blue)" />;
          })}

          <rect x={58} y={115} width={44} height={50} fill="var(--card)" stroke="var(--wb-forest)" strokeWidth={2.5} />
          <text x={80} y={145} textAnchor="middle" fill="var(--wb-terracotta)" fontSize={12} fontWeight={700} fontFamily="var(--font-mono-ui)">
            {voltage} V
          </text>

          <rect x={352} y={112} width={56} height={56} fill="var(--wb-amber)" fillOpacity={glowOpacity} />
          <rect x={360} y={120} width={40} height={40} fill="var(--card)" stroke="var(--wb-forest)" strokeWidth={2.5} />
          <text x={380} y={145} textAnchor="middle" fill="var(--wb-amber)" fontSize={12} fontWeight={700} fontFamily="var(--font-mono-ui)">
            {resistance} Ω
          </text>

          <text x={230} y={42} textAnchor="middle" fill="var(--wb-forest)" fontSize={13} fontWeight={700} fontFamily="var(--font-mono-ui)">
            I = V / R = {current} A
          </text>
          <text x={230} y={252} textAnchor="middle" fill="var(--wb-muted)" fontSize={11} fontFamily="var(--font-mono-ui)">
            FASTER SQUARES = HIGHER CURRENT FLOW
          </text>
        </svg>
      </div>

      <div className="space-y-2.5">
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase">
            <span>VOLTAGE (V)</span>
            <span className="tabular-nums" style={{ color: 'var(--coral)' }}>{voltage} V</span>
          </div>
          <input type="range" min={1} max={24} step={1} value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--coral)' }} />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase">
            <span>RESISTANCE (R)</span>
            <span className="tabular-nums" style={{ color: 'var(--cyan)' }}>{resistance} Ω</span>
          </div>
          <input type="range" min={2} max={24} step={1} value={resistance} onChange={(e) => setResistance(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--cyan)' }} />
        </label>

        <div className="p-3 rounded-xl text-[12px] font-semibold tabular-nums space-y-1" style={{ background: 'var(--code)', border: '1px solid var(--border)' }}>
          <p style={{ color: 'var(--success)' }}>Current I = {current} A</p>
          <p style={{ color: 'var(--gold)' }}>Power P = V × I = {power} W</p>
        </div>

        {onAnimateScene && (
          <button
            type="button"
            onClick={() => onAnimateScene(buildOhmsLawScene(voltage, resistance, language))}
            className="pt-btn pt-btn-primary w-full justify-center text-xs"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Animate on Whiteboard</span>
          </button>
        )}
      </div>
    </div>
  );
}

function PendulumSim({
  onAnimateScene,
}: {
  onAnimateScene?: (scene: WhiteboardScene) => void;
}) {
  const [lengthM, setLengthM] = useState(1.2);
  const [gravity, setGravity] = useState(9.8);
  const [running, setRunning] = useState(true);
  const [angle, setAngle] = useState(0.5);
  const tRef = useRef(0);

  const period = +(2 * Math.PI * Math.sqrt(lengthM / gravity)).toFixed(2);
  const omega = Math.sqrt(gravity / lengthM);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!running || reduced) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      tRef.current += dt;
      setAngle(0.55 * Math.cos(omega * tRef.current));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running, omega]);

  const pivotX = 220;
  const pivotY = 36;
  const lenPx = 70 + (lengthM / 3) * 120;
  const bobX = pivotX + lenPx * Math.sin(angle);
  const bobY = pivotY + lenPx * Math.cos(angle);

  return (
    <div className="space-y-3.5">
      <div className="p-2.5" style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}>
        <svg viewBox="0 0 440 270" className="w-full block" role="img" aria-label="Interactive simple pendulum simulation">
          <line x1={130} y1={pivotY} x2={310} y2={pivotY} stroke="var(--wb-forest)" strokeWidth={4} />
          <line x1={pivotX} y1={pivotY} x2={pivotX} y2={pivotY + lenPx} stroke="var(--wb-muted)" strokeDasharray="5 5" />
          <line x1={pivotX} y1={pivotY} x2={bobX} y2={bobY} stroke="var(--wb-ink)" strokeWidth={2.5} />
          <rect x={pivotX - 4} y={pivotY - 4} width={8} height={8} fill="var(--wb-forest)" />
          <rect x={bobX - 15} y={bobY - 15} width={30} height={30} fill="var(--wb-terracotta)" stroke="var(--wb-ink)" strokeWidth={2} />
          <text x={220} y={252} textAnchor="middle" fill="var(--wb-amber)" fontSize={13} fontWeight={700} fontFamily="var(--font-mono-ui)">
            T = 2π√(L/g) = {period} s
          </text>
        </svg>
      </div>

      <div className="space-y-2.5">
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase">
            <span>LENGTH (L)</span>
            <span className="tabular-nums">{lengthM.toFixed(1)} m</span>
          </div>
          <input type="range" min={0.5} max={3.0} step={0.1} value={lengthM} onChange={(e) => setLengthM(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--coral)' }} />
        </label>
        <label className="block space-y-1">
          <div className="flex justify-between text-[11px] font-bold uppercase">
            <span>GRAVITY (g)</span>
            <span className="tabular-nums">{gravity.toFixed(1)} m/s²</span>
          </div>
          <input type="range" min={1.6} max={24.8} step={0.1} value={gravity} onChange={(e) => setGravity(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--cyan)' }} />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {[
            { name: 'MOON', g: 1.6 },
            { name: 'EARTH', g: 9.8 },
            { name: 'JUPITER', g: 24.8 },
          ].map((p) => {
            const active = Math.abs(gravity - p.g) < 0.2;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => setGravity(p.g)}
                className="px-2.5 py-1 text-[10.5px] font-bold uppercase cursor-pointer"
                style={{
                  background: active ? 'var(--gold)' : 'var(--panel)',
                  color: active ? 'var(--gold-fg)' : 'var(--text-primary)',
                  border: '1.5px solid var(--border-strong)',
                }}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="pt-btn pt-btn-quiet text-xs"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Pause Swing' : 'Resume Swing'}</span>
          </button>
          {onAnimateScene && (
            <button
              type="button"
              onClick={() => onAnimateScene(buildPendulumScene(lengthM, gravity))}
              className="pt-btn pt-btn-primary text-xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Animate on Whiteboard</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
