import type { Language } from '../types/app';
import type {
  CircleGivenMode,
  SimulationKind,
  WBPoint,
  WhiteboardElement,
  WhiteboardPaletteKey,
  WhiteboardScene,
  WhiteboardStep,
} from '../types/whiteboard';

export const WB_WIDTH = 800;
export const WB_HEIGHT = 480;

const ALLOWED_COLORS = new Set<WhiteboardPaletteKey>([
  'ink',
  'forest',
  'terracotta',
  'blue',
  'amber',
  'muted',
]);

const ALLOWED_FILL_KEYS = new Set<string>([
  'forest_soft',
  'terracotta_soft',
  'blue_soft',
  'amber_soft',
  'none',
]);

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, num));
}

function cleanText(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1')
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\times\b/g, '×')
    .replace(/\\div\b/g, '÷')
    .replace(/\\approx\b/g, '≈')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\theta\b/g, 'θ')
    .replace(/\\Rightarrow\b/g, '⇒')
    .replace(/\\rightarrow\b/g, '→')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 ÷ $2)')
    .replace(/\$/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanColor(val: unknown): WhiteboardPaletteKey {
  if (typeof val === 'string' && ALLOWED_COLORS.has(val as WhiteboardPaletteKey)) {
    return val as WhiteboardPaletteKey;
  }
  return 'ink';
}

function cleanFill(val: unknown): string {
  if (typeof val === 'string') {
    if (ALLOWED_FILL_KEYS.has(val)) return val;
    if (val === 'transparent') return 'none';
  }
  return 'none';
}

function cleanPoints(raw: unknown, maxPoints = 40): WBPoint[] {
  if (!Array.isArray(raw)) return [];
  const pts: WBPoint[] = [];
  for (const item of raw.slice(0, maxPoints)) {
    if (item && typeof item === 'object') {
      const p = item as Record<string, unknown>;
      pts.push({
        x: clamp(p.x, 12, WB_WIDTH - 12, WB_WIDTH / 2),
        y: clamp(p.y, 12, WB_HEIGHT - 12, WB_HEIGHT / 2),
      });
    }
  }
  return pts;
}

export function sanitizeElement(raw: unknown): WhiteboardElement | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  const type = typeof e.type === 'string' ? e.type : '';
  const color = cleanColor(e.color);
  const strokeWidth = clamp(e.strokeWidth, 1, 6, 2.5);
  const dashed = Boolean(e.dashed);
  const fill = cleanFill(e.fill);

  switch (type) {
    case 'circle':
      return {
        type: 'circle',
        cx: clamp(e.cx, 30, WB_WIDTH - 30, 400),
        cy: clamp(e.cy, 30, WB_HEIGHT - 30, 240),
        r: clamp(e.r, 8, 220, 90),
        color,
        strokeWidth,
        dashed,
        fill,
        label: cleanText(e.label, 40) || undefined,
      };
    case 'line':
      return {
        type: 'line',
        x1: clamp(e.x1, 12, WB_WIDTH - 12, 100),
        y1: clamp(e.y1, 12, WB_HEIGHT - 12, 240),
        x2: clamp(e.x2, 12, WB_WIDTH - 12, 400),
        y2: clamp(e.y2, 12, WB_HEIGHT - 12, 240),
        color,
        strokeWidth,
        dashed,
        label: cleanText(e.label, 40) || undefined,
      };
    case 'arrow':
      return {
        type: 'arrow',
        x1: clamp(e.x1, 12, WB_WIDTH - 12, 100),
        y1: clamp(e.y1, 12, WB_HEIGHT - 12, 240),
        x2: clamp(e.x2, 12, WB_WIDTH - 12, 400),
        y2: clamp(e.y2, 12, WB_HEIGHT - 12, 240),
        color,
        strokeWidth,
        dashed,
        label: cleanText(e.label, 40) || undefined,
      };
    case 'arc':
      return {
        type: 'arc',
        cx: clamp(e.cx, 30, WB_WIDTH - 30, 400),
        cy: clamp(e.cy, 30, WB_HEIGHT - 30, 240),
        r: clamp(e.r, 8, 220, 60),
        startDeg: clamp(e.startDeg, -360, 720, 0),
        endDeg: clamp(e.endDeg, -360, 720, 90),
        color,
        strokeWidth,
        dashed,
      };
    case 'rect':
      return {
        type: 'rect',
        x: clamp(e.x, 12, WB_WIDTH - 24, 120),
        y: clamp(e.y, 12, WB_HEIGHT - 24, 120),
        w: clamp(e.w, 10, WB_WIDTH - 24, 140),
        h: clamp(e.h, 10, WB_HEIGHT - 24, 90),
        color,
        strokeWidth,
        dashed,
        fill,
        label: cleanText(e.label, 40) || undefined,
      };
    case 'polygon': {
      const points = cleanPoints(e.points, 24);
      if (points.length < 3) return null;
      return { type: 'polygon', points, color, strokeWidth, dashed, fill };
    }
    case 'curve': {
      const points = cleanPoints(e.points, 48);
      if (points.length < 2) return null;
      return { type: 'curve', points, color, strokeWidth, dashed };
    }
    case 'point':
      return {
        type: 'point',
        x: clamp(e.x, 12, WB_WIDTH - 12, 400),
        y: clamp(e.y, 12, WB_HEIGHT - 12, 240),
        color,
        label: cleanText(e.label, 28) || undefined,
      };
    case 'text': {
      const text = cleanText(e.text, 90);
      if (!text) return null;
      const align = e.align === 'center' || e.align === 'right' ? e.align : 'left';
      return {
        type: 'text',
        x: clamp(e.x, 16, WB_WIDTH - 16, 400),
        y: clamp(e.y, 20, WB_HEIGHT - 16, 60),
        text,
        color,
        size: clamp(e.size, 12, 28, 16),
        align,
        bold: Boolean(e.bold),
      };
    }
    case 'formula': {
      const text = cleanText(e.text, 90);
      if (!text) return null;
      const align = e.align === 'center' || e.align === 'right' ? e.align : 'left';
      return {
        type: 'formula',
        x: clamp(e.x, 16, WB_WIDTH - 16, 400),
        y: clamp(e.y, 24, WB_HEIGHT - 16, 420),
        text,
        color,
        size: clamp(e.size, 13, 28, 18),
        align,
      };
    }
    default:
      return null;
  }
}

export function sanitizeWhiteboardScene(raw: unknown): WhiteboardScene | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawSteps = Array.isArray(obj.steps) ? obj.steps : [];
  const steps: WhiteboardStep[] = [];

  for (const s of rawSteps.slice(0, 8)) {
    if (!s || typeof s !== 'object') continue;
    const stepObj = s as Record<string, unknown>;
    const rawEls = Array.isArray(stepObj.elements) ? stepObj.elements : [];
    const elements: WhiteboardElement[] = [];
    for (const el of rawEls.slice(0, 18)) {
      const clean = sanitizeElement(el);
      if (clean) elements.push(clean);
    }
    if (elements.length === 0) continue;
    steps.push({
      title: cleanText(stepObj.title, 70, `Step ${steps.length + 1}`),
      caption: cleanText(stepObj.caption, 220, ''),
      formula: cleanText(stepObj.formula, 90) || undefined,
      elements,
    });
  }

  if (steps.length === 0) return null;

  const allowedSims = new Set<SimulationKind>([
    'circle_radius',
    'pythagoras',
    'quadratic',
    'ohms_law',
    'pendulum',
  ]);
  const simKind =
    typeof obj.simulationKind === 'string' && allowedSims.has(obj.simulationKind as SimulationKind)
      ? (obj.simulationKind as SimulationKind)
      : undefined;

  return {
    title: cleanText(obj.title, 90, 'Visual Walkthrough'),
    summary: cleanText(obj.summary, 200, ''),
    subject: cleanText(obj.subject, 50, 'General'),
    simulationKind: simKind,
    steps,
  };
}

/**
 * Resolves exact SVG stroke path length estimate for smooth dashoffset animations.
 */
export function estimateElementLength(el: WhiteboardElement): number {
  switch (el.type) {
    case 'circle':
      return Math.max(1, 2 * Math.PI * el.r);
    case 'arc': {
      const sweep = Math.abs(el.endDeg - el.startDeg);
      return Math.max(1, (sweep / 360) * 2 * Math.PI * el.r);
    }
    case 'line':
    case 'arrow':
      return Math.max(1, Math.hypot(el.x2 - el.x1, el.y2 - el.y1));
    case 'rect':
      return Math.max(1, 2 * (el.w + el.h));
    case 'polygon': {
      let total = 0;
      for (let i = 0; i < el.points.length; i++) {
        const a = el.points[i];
        const b = el.points[(i + 1) % el.points.length];
        total += Math.hypot(b.x - a.x, b.y - a.y);
      }
      return Math.max(1, total);
    }
    case 'curve': {
      let total = 0;
      for (let i = 1; i < el.points.length; i++) {
        total += Math.hypot(el.points[i].x - el.points[i - 1].x, el.points[i].y - el.points[i - 1].y);
      }
      return Math.max(1, total);
    }
    case 'point':
      return 32;
    case 'text':
      return Math.max(40, el.text.length * 8);
    case 'formula':
      return Math.max(60, el.text.length * 10);
  }
}

/**
 * Computes exact pencil tip position (x, y) along any drawable element for progress t in [0, 1].
 */
export function sampleElementAtProgress(el: WhiteboardElement, rawT: number): WBPoint {
  const t = Math.max(0, Math.min(1, rawT));

  switch (el.type) {
    case 'line':
    case 'arrow':
      return {
        x: el.x1 + (el.x2 - el.x1) * t,
        y: el.y1 + (el.y2 - el.y1) * t,
      };
    case 'circle': {
      const angle = t * Math.PI * 2;
      return {
        x: el.cx + el.r * Math.cos(angle),
        y: el.cy + el.r * Math.sin(angle),
      };
    }
    case 'arc': {
      const deg = el.startDeg + (el.endDeg - el.startDeg) * t;
      const rad = (deg * Math.PI) / 180;
      return {
        x: el.cx + el.r * Math.cos(rad),
        y: el.cy + el.r * Math.sin(rad),
      };
    }
    case 'rect': {
      const perim = 2 * (el.w + el.h);
      const d = t * perim;
      if (d <= el.w) return { x: el.x + d, y: el.y };
      if (d <= el.w + el.h) return { x: el.x + el.w, y: el.y + (d - el.w) };
      if (d <= 2 * el.w + el.h) return { x: el.x + el.w - (d - el.w - el.h), y: el.y + el.h };
      return { x: el.x, y: el.y + el.h - (d - 2 * el.w - el.h) };
    }
    case 'polygon': {
      const pts = el.points;
      if (pts.length === 0) return { x: WB_WIDTH / 2, y: WB_HEIGHT / 2 };
      const segs: number[] = [];
      let total = 0;
      for (let i = 0; i < pts.length; i++) {
        const len = Math.hypot(pts[(i + 1) % pts.length].x - pts[i].x, pts[(i + 1) % pts.length].y - pts[i].y);
        segs.push(len);
        total += len;
      }
      if (total <= 0) return pts[0];
      let target = t * total;
      for (let i = 0; i < segs.length; i++) {
        if (target <= segs[i] || i === segs.length - 1) {
          const local = segs[i] > 0 ? target / segs[i] : 0;
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          return { x: a.x + (b.x - a.x) * local, y: a.y + (b.y - a.y) * local };
        }
        target -= segs[i];
      }
      return pts[0];
    }
    case 'curve': {
      const pts = el.points;
      if (pts.length === 0) return { x: WB_WIDTH / 2, y: WB_HEIGHT / 2 };
      if (pts.length === 1) return pts[0];
      const segs: number[] = [];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        const len = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        segs.push(len);
        total += len;
      }
      if (total <= 0) return pts[0];
      let target = t * total;
      for (let i = 0; i < segs.length; i++) {
        if (target <= segs[i] || i === segs.length - 1) {
          const local = segs[i] > 0 ? target / segs[i] : 0;
          return {
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * local,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * local,
          };
        }
        target -= segs[i];
      }
      return pts[pts.length - 1];
    }
    case 'point':
      return { x: el.x, y: el.y };
    case 'text':
    case 'formula': {
      const width = el.text.length * ((el.size ?? 16) * 0.52);
      const startX =
        el.align === 'center' ? el.x - width / 2 : el.align === 'right' ? el.x - width : el.x;
      return { x: startX + width * t, y: el.y - 4 };
    }
  }
}

export function buildArcSvgPath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(s);
  const y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e);
  const y2 = cy + r * Math.sin(e);
  const sweep = Math.abs(endDeg - startDeg);
  const largeArc = sweep > 180 ? 1 : 0;
  const sweepFlag = endDeg >= startDeg ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * Auto-detects whether a question in EN/HI/MR matches an interactive simulation lab.
 */
export function detectSimulationTopic(text: string): SimulationKind | null {
  const q = text.toLowerCase();
  if (
    /circle|radius|diameter|circumference|त्रिज्या|व्यास|वृत्त|परिधि|वर्तुळ|परीघ/.test(q)
  ) {
    return 'circle_radius';
  }
  if (
    /pythagor|hypotenuse|right triangle|right-angled|पायथागोरस|कर्ण|काटकोन|समकोण/.test(q)
  ) {
    return 'pythagoras';
  }
  if (
    /ohm|electric current|voltage|resistance|circuit|ओम|विद्युत|प्रतिरोध|विद्युत प्रवाह|व्होल्टेज/.test(q)
  ) {
    return 'ohms_law';
  }
  if (
    /parabola|quadratic|ax\^2|vertex|roots of|परवलय|वर्गसमीकरण|द्विघात/.test(q)
  ) {
    return 'quadratic';
  }
  if (
    /pendulum|time period|oscillat|लोलक|आवर्तकाल/.test(q)
  ) {
    return 'pendulum';
  }
  return null;
}

export function shouldAutoSuggestWhiteboard(text: string): boolean {
  if (detectSimulationTopic(text)) return true;
  const q = text.toLowerCase();
  return /triangle|area|perimeter|volume|graph|angle|polygon|force|motion|gravity|photosynthesis|refraction|lens|mirror|wave|fraction|equation|solve|diagram|draw|visual|animate|simulate|चित्र|आकृती|दिखाओ|दाखवा|समझाओ/.test(
    q,
  );
}

/**
 * Deterministic, mathematically exact Pencil Whiteboard scene for Circle & Radius.
 */
export function buildCircleRadiusScene(
  radiusCm: number,
  givenMode: CircleGivenMode,
  lang: Language = 'en',
): WhiteboardScene {
  const r = Math.max(1, Math.min(12, Math.round(radiusCm * 10) / 10));
  const d = +(r * 2).toFixed(2);
  const C = +(2 * Math.PI * r).toFixed(2);
  const A = +(Math.PI * r * r).toFixed(2);

  // Scaled pixel radius inside our 800x480 whiteboard
  const cx = 250;
  const cy = 225;
  const rPx = Math.round(62 + (r / 12) * 86);

  const titles = {
    en: {
      title: 'How to Find Circle Radius',
      summary: 'Step-by-step pencil construction linking center, radius, diameter, circumference, and area.',
      s1t: '1. Center O',
      s1c: 'Every point on a circle stays at the exact same distance from this center dot O.',
      s2t: '2. Trace Circle',
      s2c: 'Swing the compass pencil 360° around O. The full boundary length is the circumference C.',
      s3t: '3. Draw Radius r',
      s3c: 'Connect center O to any point A on the edge. That straight line segment is the radius r.',
      s4t: '4. Diameter d',
      s4c: 'Stretch the line straight through O to the opposite edge B. Notice that d = 2 × r.',
      s5t: `5. Solve (${givenMode})`,
      s5c:
        givenMode === 'diameter'
          ? `Given d = ${d} cm, divide the diameter by 2 to get r = ${r} cm.`
          : givenMode === 'circumference'
            ? `Given C = ${C} cm, divide by 2π (≈ 6.283) to get r = ${r} cm.`
            : givenMode === 'area'
              ? `Given A = ${A} cm², divide by π and take the square root to get r = ${r} cm.`
              : `With r = ${r} cm: diameter is ${d} cm, circumference is ${C} cm, and area is ${A} cm².`,
    },
    hi: {
      title: 'वृत्त की त्रिज्या (Radius) कैसे निकालें',
      summary: 'केंद्र, त्रिज्या, व्यास, परिधि और क्षेत्रफल का पेंसिल से स्टेप-बाय-स्टेप चित्र।',
      s1t: '1. केंद्र O',
      s1c: 'वृत्त की हर किनारे वाली बिंदु इस केंद्र O से बिल्कुल बराबर दूरी पर होती है।',
      s2t: '2. वृत्त बनाएँ',
      s2c: 'कंपास की पेंसिल को 360° घुमाएँ। पूरी गोल सीमा की लंबाई परिधि (C) कहलाती है।',
      s3t: '3. त्रिज्या r',
      s3c: 'केंद्र O से किनारे के किसी भी बिंदु A तक सीधी रेखा खींचें। यही त्रिज्या r है।',
      s4t: '4. व्यास d',
      s4c: 'रेखा को O से होते हुए दूसरे किनारे B तक बढ़ाएँ। व्यास हमेशा त्रिज्या का दुगना (d = 2r) होता है।',
      s5t: `5. सूत्र (${givenMode})`,
      s5c:
        givenMode === 'diameter'
          ? `यदि व्यास d = ${d} cm है, तो उसे 2 से भाग दें: r = ${r} cm।`
          : givenMode === 'circumference'
            ? `यदि परिधि C = ${C} cm है, तो 2π से भाग दें: r = ${r} cm।`
            : givenMode === 'area'
              ? `यदि क्षेत्रफल A = ${A} cm² है, तो A ÷ π का वर्गमूल लें: r = ${r} cm।`
              : `r = ${r} cm होने पर: व्यास ${d} cm, परिधि ${C} cm और क्षेत्रफल ${A} cm² है।`,
    },
    mr: {
      title: 'वर्तुळाची त्रिज्या (Radius) कशी काढायची',
      summary: 'केंद्रबिंदू, त्रिज्या, व्यास, परीघ आणि क्षेत्रफळाची पेन्सिलने टप्प्याटप्प्याने आकृती.',
      s1t: '1. केंद्र O',
      s1c: 'वर्तुळावरील प्रत्येक बिंदू या केंद्रबिंदू O पासून अगदी समान अंतरावर असतो.',
      s2t: '2. वर्तुळ काढा',
      s2c: 'कंपासची पेन्सिल 360° फिरवा. या पूर्ण गोल सीमेच्या लांबीला परीघ (C) म्हणतात.',
      s3t: '3. त्रिज्या r',
      s3c: 'केंद्र O पासून कडेवरील A बिंदूपर्यंत सरळ रेषा काढा. हीच वर्तुळाची त्रिज्या r आहे.',
      s4t: '4. व्यास d',
      s4c: 'हीच रेषा O मधून पुढे विरुद्ध कडेवरील B बिंदूपर्यंत न्या. नेहमी d = 2 × r असतो.',
      s5t: `5. सूत्र (${givenMode})`,
      s5c:
        givenMode === 'diameter'
          ? `व्यास d = ${d} cm दिला असल्यास 2 ने भागा: r = ${r} cm.`
          : givenMode === 'circumference'
            ? `परीघ C = ${C} cm दिला असल्यास 2π ने भागा: r = ${r} cm.`
            : givenMode === 'area'
              ? `क्षेत्रफळ A = ${A} cm² असल्यास A ÷ π चे वर्गमूल काढा: r = ${r} cm.`
              : `r = ${r} cm साठी: व्यास ${d} cm, परीघ ${C} cm आणि क्षेत्रफळ ${A} cm².`,
    },
  }[lang];

  const formulaLine =
    givenMode === 'diameter'
      ? `r = d / 2 = ${d} / 2 = ${r} cm`
      : givenMode === 'circumference'
        ? `r = C / (2π) = ${C} / 6.283 = ${r} cm`
        : givenMode === 'area'
          ? `r = √(A / π) = √(${A} / 3.142) = ${r} cm`
          : `d = 2r = ${d} cm  ·  C = 2πr = ${C} cm`;

  return {
    title: titles.title,
    summary: titles.summary,
    subject: 'Mathematics',
    simulationKind: 'circle_radius',
    steps: [
      {
        title: titles.s1t,
        caption: titles.s1c,
        formula: 'Center = O',
        elements: [
          { type: 'line', x1: cx - 18, y1: cy, x2: cx + 18, y2: cy, color: 'muted', strokeWidth: 1.5, dashed: true },
          { type: 'line', x1: cx, y1: cy - 18, x2: cx, y2: cy + 18, color: 'muted', strokeWidth: 1.5, dashed: true },
          { type: 'point', x: cx, y: cy, color: 'forest', label: 'O (center)' },
          { type: 'text', x: 470, y: 120, text: 'Step 1: Fix center O', color: 'forest', size: 17, bold: true },
          { type: 'text', x: 470, y: 150, text: 'Pin compass needle here.', color: 'muted', size: 15 },
        ],
      },
      {
        title: titles.s2t,
        caption: titles.s2c,
        formula: 'C = 2πr',
        elements: [
          { type: 'circle', cx, cy, r: rPx, color: 'forest', strokeWidth: 3, fill: 'forest_soft' },
          { type: 'text', x: cx, y: cy - rPx - 18, text: `Circumference C = ${C} cm`, color: 'forest', size: 14, align: 'center', bold: true },
          { type: 'text', x: 470, y: 195, text: 'Step 2: Full 360° loop', color: 'ink', size: 16, bold: true },
          { type: 'formula', x: 470, y: 225, text: 'C = 2πr', color: 'forest', size: 18 },
        ],
      },
      {
        title: titles.s3t,
        caption: titles.s3c,
        formula: `r = ${r} cm`,
        elements: [
          { type: 'arrow', x1: cx, y1: cy, x2: cx + rPx, y2: cy, color: 'terracotta', strokeWidth: 3.5 },
          { type: 'point', x: cx + rPx, y: cy, color: 'terracotta', label: 'A' },
          { type: 'text', x: cx + rPx / 2, y: cy - 12, text: `r = ${r} cm`, color: 'terracotta', size: 15, align: 'center', bold: true },
          { type: 'text', x: 470, y: 270, text: 'Step 3: Center O → Edge A', color: 'terracotta', size: 16, bold: true },
          { type: 'formula', x: 470, y: 300, text: `radius r = ${r} cm`, color: 'terracotta', size: 18 },
        ],
      },
      {
        title: titles.s4t,
        caption: titles.s4c,
        formula: `d = 2r = ${d} cm`,
        elements: [
          { type: 'line', x1: cx - rPx, y1: cy, x2: cx, y2: cy, color: 'blue', strokeWidth: 3, dashed: true },
          { type: 'point', x: cx - rPx, y: cy, color: 'blue', label: 'B' },
          { type: 'line', x1: cx - rPx, y1: cy + rPx + 24, x2: cx + rPx, y2: cy + rPx + 24, color: 'blue', strokeWidth: 2 },
          { type: 'line', x1: cx - rPx, y1: cy + rPx + 16, x2: cx - rPx, y2: cy + rPx + 32, color: 'blue', strokeWidth: 2 },
          { type: 'line', x1: cx + rPx, y1: cy + rPx + 16, x2: cx + rPx, y2: cy + rPx + 32, color: 'blue', strokeWidth: 2 },
          { type: 'text', x: cx, y: cy + rPx + 46, text: `Diameter d = 2 × ${r} = ${d} cm`, color: 'blue', size: 14, align: 'center', bold: true },
        ],
      },
      {
        title: titles.s5t,
        caption: titles.s5c,
        formula: formulaLine,
        elements: [
          { type: 'rect', x: 455, y: 332, w: 315, h: 98, color: 'forest', strokeWidth: 2, fill: 'forest_soft' },
          { type: 'text', x: 473, y: 358, text: givenMode === 'diameter' ? 'From Diameter (d):' : givenMode === 'circumference' ? 'From Circumference (C):' : givenMode === 'area' ? 'From Area (A):' : 'All Circle Formulas:', color: 'forest', size: 14, bold: true },
          { type: 'formula', x: 473, y: 386, text: givenMode === 'diameter' ? 'r = d ÷ 2' : givenMode === 'circumference' ? 'r = C ÷ (2π)' : givenMode === 'area' ? 'r = √(A ÷ π)' : `A = πr² = ${A} cm²`, color: 'ink', size: 17 },
          { type: 'formula', x: 473, y: 414, text: `⇒ r = ${r} cm`, color: 'terracotta', size: 18 },
        ],
      },
    ],
  };
}

/**
 * Deterministic Pythagoras theorem visual proof scene.
 */
export function buildPythagorasScene(aVal: number, bVal: number): WhiteboardScene {
  const a = Math.max(2, Math.min(8, Math.round(aVal)));
  const b = Math.max(2, Math.min(8, Math.round(bVal)));
  const c = +Math.sqrt(a * a + b * b).toFixed(2);
  const scale = Math.min(26, Math.floor(155 / Math.max(a, b)));

  const x0 = 260;
  const y0 = 290;
  const ax = x0 + a * scale;
  const by = y0 - b * scale;

  return {
    title: 'Pythagoras Theorem — Visual Proof',
    summary: 'See how squares built on sides a and b add up exactly to the square on hypotenuse c.',
    subject: 'Mathematics',
    simulationKind: 'pythagoras',
    steps: [
      {
        title: '1. Draw the right triangle',
        caption: `Start with base a = ${a} and height b = ${b} meeting at a 90° angle.`,
        formula: `a = ${a}, b = ${b}`,
        elements: [
          { type: 'polygon', points: [{ x: x0, y: y0 }, { x: ax, y: y0 }, { x: x0, y: by }], color: 'forest', strokeWidth: 3, fill: 'forest_soft' },
          { type: 'rect', x: x0, y: y0 - 16, w: 16, h: 16, color: 'ink', strokeWidth: 1.8 },
          { type: 'text', x: (x0 + ax) / 2, y: y0 + 20, text: `a = ${a}`, color: 'blue', size: 15, align: 'center', bold: true },
          { type: 'text', x: x0 - 14, y: (y0 + by) / 2, text: `b = ${b}`, color: 'terracotta', size: 15, align: 'right', bold: true },
        ],
      },
      {
        title: '2. Build squares on sides a and b',
        caption: `Area of base square is a² = ${a * a}. Area of height square is b² = ${b * b}.`,
        formula: `a² = ${a * a},  b² = ${b * b}`,
        elements: [
          { type: 'rect', x: x0, y: y0, w: a * scale, h: Math.min(130, a * scale), color: 'blue', strokeWidth: 2.2, fill: 'blue_soft' },
          { type: 'text', x: x0 + (a * scale) / 2, y: y0 + Math.min(130, a * scale) / 2 + 6, text: `a² = ${a * a}`, color: 'blue', size: 15, align: 'center', bold: true },
          { type: 'rect', x: x0 - Math.min(130, b * scale), y: by, w: Math.min(130, b * scale), h: b * scale, color: 'terracotta', strokeWidth: 2.2, fill: 'terracotta_soft' },
          { type: 'text', x: x0 - Math.min(130, b * scale) / 2, y: by + (b * scale) / 2 + 6, text: `b² = ${b * b}`, color: 'terracotta', size: 15, align: 'center', bold: true },
        ],
      },
      {
        title: '3. Solve for hypotenuse c',
        caption: `Adding both squares gives c² = ${a * a} + ${b * b} = ${a * a + b * b}, so c = √${a * a + b * b} ≈ ${c}.`,
        formula: `c = √(${a * a} + ${b * b}) = ${c}`,
        elements: [
          { type: 'line', x1: x0, y1: by, x2: ax, y2: y0, color: 'forest', strokeWidth: 4 },
          { type: 'text', x: (x0 + ax) / 2 + 18, y: (by + y0) / 2 - 12, text: `c ≈ ${c}`, color: 'forest', size: 17, bold: true },
          { type: 'rect', x: 485, y: 120, w: 280, h: 170, color: 'forest', strokeWidth: 2, fill: 'forest_soft' },
          { type: 'text', x: 505, y: 152, text: 'Pythagoras Theorem', color: 'forest', size: 16, bold: true },
          { type: 'formula', x: 505, y: 192, text: 'a² + b² = c²', color: 'ink', size: 20 },
          { type: 'formula', x: 505, y: 226, text: `${a * a} + ${b * b} = ${a * a + b * b}`, color: 'blue', size: 18 },
          { type: 'formula', x: 505, y: 262, text: `c = ${c}`, color: 'terracotta', size: 20 },
        ],
      },
    ],
  };
}

/**
 * Curated offline fallback scene if user clicks Whiteboard offline without AI.
 */
export function buildPhotosynthesisOfflineScene(): WhiteboardScene {
  return {
    title: 'How Photosynthesis Works',
    summary: 'Leaves absorb sunlight, water, and CO₂ to make glucose food and release oxygen.',
    subject: 'Biology',
    steps: [
      {
        title: '1. Roots draw up water (H₂O)',
        caption: 'Soil water travels upward through xylem vessels into the leaf.',
        formula: 'H₂O (water)',
        elements: [
          { type: 'rect', x: 285, y: 170, w: 230, h: 110, color: 'forest', strokeWidth: 3, fill: 'forest_soft' },
          { type: 'text', x: 400, y: 228, text: 'Green Leaf (Chlorophyll)', color: 'forest', size: 16, align: 'center', bold: true },
          { type: 'arrow', x1: 400, y1: 390, x2: 400, y2: 285, color: 'blue', strokeWidth: 3 },
          { type: 'text', x: 400, y: 416, text: 'Water (H₂O) from roots', color: 'blue', size: 14, align: 'center', bold: true },
        ],
      },
      {
        title: '2. Sunlight + CO₂ enter the leaf',
        caption: 'Sunlight powers the reaction while stomata breathe in carbon dioxide (CO₂).',
        formula: '6CO₂ + 6H₂O + Light',
        elements: [
          { type: 'circle', cx: 140, cy: 95, r: 34, color: 'amber', strokeWidth: 3, fill: 'amber_soft' },
          { type: 'arrow', x1: 175, y1: 118, x2: 282, y2: 185, color: 'amber', strokeWidth: 3 },
          { type: 'text', x: 140, y: 100, text: 'Sun', color: 'amber', size: 14, align: 'center', bold: true },
          { type: 'arrow', x1: 130, y1: 230, x2: 278, y2: 230, color: 'muted', strokeWidth: 3 },
          { type: 'text', x: 190, y: 215, text: 'CO₂ (air)', color: 'muted', size: 14, align: 'center', bold: true },
        ],
      },
      {
        title: '3. Glucose & Oxygen produced',
        caption: 'The leaf makes glucose sugar for growth and releases O₂ back into the air.',
        formula: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
        elements: [
          { type: 'arrow', x1: 520, y1: 205, x2: 660, y2: 165, color: 'forest', strokeWidth: 3 },
          { type: 'text', x: 670, y: 162, text: 'Oxygen (O₂)', color: 'forest', size: 14, bold: true },
          { type: 'arrow', x1: 520, y1: 255, x2: 660, y2: 295, color: 'terracotta', strokeWidth: 3 },
          { type: 'text', x: 670, y: 298, text: 'Glucose (food)', color: 'terracotta', size: 14, bold: true },
          { type: 'formula', x: 400, y: 454, text: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂', color: 'forest', size: 17, align: 'center' },
        ],
      },
    ],
  };
}

/**
 * Deterministic Ohm's Law (V = I × R) visual circuit whiteboard scene.
 */
export function buildOhmsLawScene(
  voltage = 12,
  resistance = 6,
  lang: Language = 'en',
): WhiteboardScene {
  const v = Math.max(1, Math.min(24, Math.round(voltage)));
  const r = Math.max(1, Math.min(24, Math.round(resistance)));
  const current = +(v / r).toFixed(2);
  const power = +(v * current).toFixed(1);

  const titles = {
    en: {
      title: "Ohm's Law — Electric Circuit",
      summary: 'Step-by-step circuit diagram connecting voltage V, resistance R, and current I.',
      s1t: '1. Voltage Source (V)',
      s1c: `A ${v} V battery creates electrical pressure pushing charges around the loop.`,
      s2t: '2. Complete Wire Loop & Resistor (R)',
      s2c: `Connect a ${r} Ω resistor across the circuit to control how easily charge flows.`,
      s3t: '3. Solve Current (I = V ÷ R)',
      s3c: `Dividing ${v} V by ${r} Ω gives current I = ${current} A and power P = ${power} W.`,
    },
    hi: {
      title: 'ओम का नियम (Ohm’s Law) — विद्युत परिपथ',
      summary: 'वोल्टेज (V), प्रतिरोध (R) और विद्युत धारा (I) का स्टेप-बाय-स्टेप चित्र।',
      s1t: '1. बैटरी वोल्टेज (V)',
      s1c: `${v} V की बैटरी पानी के दबाव की तरह आवेश को आगे धकेलती है।`,
      s2t: '2. परिपथ और प्रतिरोध (R)',
      s2c: `परिपथ में ${r} Ω का प्रतिरोधक जोड़ें जो धारा के प्रवाह को नियंत्रित करता है।`,
      s3t: '3. धारा निकालें (I = V ÷ R)',
      s3c: `${v} V को ${r} Ω से भाग देने पर धारा I = ${current} A प्राप्त होती है।`,
    },
    mr: {
      title: 'ओमचा नियम (Ohm’s Law) — विद्युत परिपथ',
      summary: 'व्होल्टेज (V), रोध (R) आणि विद्युत प्रवाह (I) यांची टप्प्याटप्प्याने आकृती.',
      s1t: '1. बॅटरी व्होल्टेज (V)',
      s1c: `${v} V बॅटरी विद्युत प्रभाराला पुढे ढकलणारा दाब तयार करते.`,
      s2t: '2. पूर्ण परिपथ व रोध (R)',
      s2c: `परिपथात ${r} Ω चा रोधक जोडा जो प्रवाहावर नियंत्रण ठेवतो.`,
      s3t: '3. विद्युत प्रवाह काढा (I = V ÷ R)',
      s3c: `${v} V ला ${r} Ω ने भागल्यास प्रवाह I = ${current} A मिळतो.`,
    },
  }[lang];

  return {
    title: titles.title,
    summary: titles.summary,
    subject: 'Physics',
    simulationKind: 'ohms_law',
    steps: [
      {
        title: titles.s1t,
        caption: titles.s1c,
        formula: `V = ${v} V`,
        elements: [
          { type: 'rect', x: 75, y: 185, w: 64, h: 90, color: 'terracotta', strokeWidth: 3, fill: 'terracotta_soft', label: `${v}V` },
          { type: 'text', x: 107, y: 172, text: 'Battery (+ / −)', color: 'terracotta', size: 14, align: 'center', bold: true },
          { type: 'text', x: 470, y: 120, text: `Given Voltage V = ${v} V`, color: 'terracotta', size: 16, bold: true },
        ],
      },
      {
        title: titles.s2t,
        caption: titles.s2c,
        formula: `R = ${r} Ω`,
        elements: [
          { type: 'line', x1: 107, y1: 185, x2: 107, y2: 110, color: 'forest', strokeWidth: 3 },
          { type: 'line', x1: 107, y1: 110, x2: 375, y2: 110, color: 'forest', strokeWidth: 3 },
          { type: 'line', x1: 375, y1: 110, x2: 375, y2: 185, color: 'forest', strokeWidth: 3 },
          { type: 'rect', x: 343, y: 185, w: 64, h: 90, color: 'amber', strokeWidth: 3, fill: 'amber_soft', label: `${r}Ω` },
          { type: 'line', x1: 375, y1: 275, x2: 375, y2: 350, color: 'forest', strokeWidth: 3 },
          { type: 'line', x1: 375, y1: 350, x2: 107, y2: 350, color: 'forest', strokeWidth: 3 },
          { type: 'line', x1: 107, y1: 350, x2: 107, y2: 275, color: 'forest', strokeWidth: 3 },
          { type: 'text', x: 470, y: 162, text: `Resistance R = ${r} Ω`, color: 'amber', size: 16, bold: true },
        ],
      },
      {
        title: titles.s3t,
        caption: titles.s3c,
        formula: `I = V / R = ${v} / ${r} = ${current} A`,
        elements: [
          { type: 'arrow', x1: 165, y1: 92, x2: 315, y2: 92, color: 'blue', strokeWidth: 3.5, label: `I = ${current} A` },
          { type: 'rect', x: 465, y: 215, w: 295, h: 155, color: 'forest', strokeWidth: 2, fill: 'forest_soft' },
          { type: 'formula', x: 485, y: 252, text: 'V = I × R  ⇒  I = V ÷ R', color: 'ink', size: 17 },
          { type: 'formula', x: 485, y: 292, text: `I = ${v} ÷ ${r} = ${current} A`, color: 'blue', size: 19 },
          { type: 'formula', x: 485, y: 332, text: `Power P = V × I = ${power} W`, color: 'forest', size: 16 },
        ],
      },
    ],
  };
}

/**
 * Deterministic Quadratic Parabola visual scene.
 */
export function buildQuadraticScene(a = 1, b = -2, c = -3): WhiteboardScene {
  const vx = -b / (2 * a);
  const vy = a * vx * vx + b * vx + c;
  const cx = 240;
  const cy = 240;
  const sx = 28;
  const sy = 18;
  const pts: WBPoint[] = [];
  for (let x = -4; x <= 5.5; x += 0.5) {
    const y = a * x * x + b * x + c;
    if (y >= -9 && y <= 9) {
      pts.push({ x: Math.round(cx + x * sx), y: Math.round(cy - y * sy) });
    }
  }

  return {
    title: 'Quadratic Function & Vertex',
    summary: 'Sketching axes, parabola curve, vertex turning point, and x-intercepts.',
    subject: 'Mathematics',
    simulationKind: 'quadratic',
    steps: [
      {
        title: '1. Coordinate Axes & Symmetry Line',
        caption: `Draw X-Y axes and axis of symmetry x = -b/(2a) = ${vx.toFixed(1)}.`,
        formula: `x = ${vx.toFixed(1)}`,
        elements: [
          { type: 'line', x1: 70, y1: cy, x2: 420, y2: cy, color: 'muted', strokeWidth: 2 },
          { type: 'line', x1: cx, y1: 65, x2: cx, y2: 415, color: 'muted', strokeWidth: 2 },
          { type: 'line', x1: cx + vx * sx, y1: 70, x2: cx + vx * sx, y2: 410, color: 'blue', strokeWidth: 2, dashed: true },
          { type: 'text', x: 470, y: 120, text: 'y = x² − 2x − 3', color: 'forest', size: 18, bold: true },
        ],
      },
      {
        title: '2. Trace the Parabola Curve',
        caption: 'Plot smooth symmetric points opening upward because a > 0.',
        formula: 'y = ax² + bx + c',
        elements: [
          { type: 'curve', points: pts, color: 'forest', strokeWidth: 3.2 },
          { type: 'point', x: cx + vx * sx, y: cy - vy * sy, color: 'terracotta', label: `V(${vx},${vy})` },
        ],
      },
      {
        title: '3. Mark Roots (x-intercepts)',
        caption: 'Where y = 0, the curve crosses the x-axis at x = −1 and x = 3.',
        formula: '(x − 3)(x + 1) = 0',
        elements: [
          { type: 'point', x: cx - 1 * sx, y: cy, color: 'blue', label: '(-1, 0)' },
          { type: 'point', x: cx + 3 * sx, y: cy, color: 'blue', label: '(3, 0)' },
          { type: 'rect', x: 465, y: 185, w: 290, h: 145, color: 'forest', strokeWidth: 2, fill: 'forest_soft' },
          { type: 'formula', x: 485, y: 225, text: `Vertex = (${vx}, ${vy})`, color: 'terracotta', size: 18 },
          { type: 'formula', x: 485, y: 265, text: 'Roots: x = −1, x = 3', color: 'blue', size: 18 },
        ],
      },
    ],
  };
}

/**
 * Deterministic Simple Pendulum visual scene.
 */
export function buildPendulumScene(lengthM = 1.2, gravity = 9.8): WhiteboardScene {
  const period = +(2 * Math.PI * Math.sqrt(lengthM / gravity)).toFixed(2);
  return {
    title: 'Simple Pendulum — Time Period',
    summary: 'How string length L and gravity g determine one full oscillation period T.',
    subject: 'Physics',
    simulationKind: 'pendulum',
    steps: [
      {
        title: '1. Fixed Pivot & Equilibrium Line',
        caption: 'Hang a inextensible string from a rigid support; dashed line marks rest position.',
        formula: `L = ${lengthM} m`,
        elements: [
          { type: 'line', x1: 150, y1: 80, x2: 330, y2: 80, color: 'forest', strokeWidth: 4 },
          { type: 'line', x1: 240, y1: 80, x2: 240, y2: 340, color: 'muted', strokeWidth: 2, dashed: true },
          { type: 'point', x: 240, y: 80, color: 'forest', label: 'Pivot' },
        ],
      },
      {
        title: '2. Displace Bob by Small Angle θ',
        caption: 'Gravity pulls the displaced bob back toward equilibrium along a circular arc.',
        formula: `g = ${gravity} m/s²`,
        elements: [
          { type: 'line', x1: 240, y1: 80, x2: 345, y2: 305, color: 'ink', strokeWidth: 3, label: `L = ${lengthM}m` },
          { type: 'circle', cx: 345, cy: 305, r: 22, color: 'terracotta', strokeWidth: 3, fill: 'terracotta_soft', label: 'm' },
          { type: 'arc', cx: 240, cy: 80, r: 248, startDeg: 65, endDeg: 115, color: 'amber', strokeWidth: 2.5, dashed: true },
        ],
      },
      {
        title: '3. Calculate Time Period T',
        caption: `Period depends only on length L and gravity g — not bob mass! T = ${period} s.`,
        formula: `T = 2π√(L/g) = ${period} s`,
        elements: [
          { type: 'rect', x: 465, y: 155, w: 295, h: 155, color: 'forest', strokeWidth: 2, fill: 'forest_soft' },
          { type: 'formula', x: 485, y: 198, text: 'T = 2π × √(L ÷ g)', color: 'ink', size: 18 },
          { type: 'formula', x: 485, y: 240, text: `L = ${lengthM} m, g = ${gravity} m/s²`, color: 'blue', size: 16 },
          { type: 'formula', x: 485, y: 280, text: `⇒ T ≈ ${period} s`, color: 'terracotta', size: 20 },
        ],
      },
    ],
  };
}

export function getOfflineWhiteboardScene(
  promptOrKind: string,
  lang: Language,
): WhiteboardScene {
  if (promptOrKind === 'pythagoras') return buildPythagorasScene(3, 4);
  if (promptOrKind === 'circle_radius') return buildCircleRadiusScene(5, 'diameter', lang);
  if (promptOrKind === 'ohms_law') return buildOhmsLawScene(12, 6, lang);
  if (promptOrKind === 'quadratic') return buildQuadraticScene(1, -2, -3);
  if (promptOrKind === 'pendulum') return buildPendulumScene(1.2, 9.8);

  const sim = detectSimulationTopic(promptOrKind);
  if (sim === 'pythagoras') return buildPythagorasScene(3, 4);
  if (sim === 'circle_radius') return buildCircleRadiusScene(5, 'diameter', lang);
  if (sim === 'ohms_law') return buildOhmsLawScene(12, 6, lang);
  if (sim === 'quadratic') return buildQuadraticScene(1, -2, -3);
  if (sim === 'pendulum') return buildPendulumScene(1.2, 9.8);

  if (/photo|plant|leaf|प्रकाश|वनस्पती/.test(promptOrKind.toLowerCase())) {
    return buildPhotosynthesisOfflineScene();
  }
  return buildCircleRadiusScene(5, 'diameter', lang);
}
