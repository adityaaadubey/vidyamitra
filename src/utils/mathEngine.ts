// Deterministic math utilities for VidyaMitra AI (safe parser, zero eval/Function)

export interface LinearSolution {
  ok: boolean;
  equation: string;
  a: number;
  b: number;
  c: number;
  x?: number;
  steps: string[];
  verification?: string;
  error?: string;
}

export interface QuadraticSolution {
  ok: boolean;
  a: number;
  b: number;
  c: number;
  discriminant: number;
  roots: string[];
  nature: 'real_distinct' | 'real_equal' | 'complex';
  steps: string[];
  error?: string;
}

export interface MistakeCheckResult {
  hasMistake: boolean;
  stepNumber?: number;
  message: string;
  correctSteps: string[];
  rule: string;
}

function formatNum(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  const rounded = Math.abs(n) < 1e-10 ? 0 : Number(n.toFixed(4));
  return String(rounded);
}

/**
 * Safely evaluates basic arithmetic and scientific math expressions
 * using a recursive descent parser (supports +, -, *, /, ^, %, parentheses,
 * sin, cos, tan, sqrt, log, ln, abs, pi, e, and optional variable x).
 */
export function evaluateMathExpression(rawExpr: string, xValue = 0): number {
  let expr = rawExpr
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi');

  // Insert implicit multiplication (e.g., 2x -> 2*x, 2(3) -> 2*(3), )( -> )*( )
  expr = expr
    .replace(/(\d)(x|pi|\()/g, '$1*$2')
    .replace(/(x|\))(x|\d|\()/g, '$1*$2');

  let pos = 0;

  function peek(): string {
    return expr[pos] || '';
  }

  function consume(expected?: string): string {
    const ch = expr[pos];
    if (expected && ch !== expected) {
      throw new Error(`Expected '${expected}'`);
    }
    pos += 1;
    return ch;
  }

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) return NaN;
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume('(');
      const val = parseExpression();
      consume(')');
      return val;
    }

    const numMatch = expr.slice(pos).match(/^(\d+(\.\d+)?|\.\d+)/);
    if (numMatch) {
      pos += numMatch[0].length;
      return Number(numMatch[0]);
    }

    const idMatch = expr.slice(pos).match(/^[a-z]+/);
    if (idMatch) {
      const id = idMatch[0];
      pos += id.length;
      if (id === 'x') return xValue;
      if (id === 'pi') return Math.PI;
      if (id === 'e') return Math.E;

      if (peek() === '(') {
        consume('(');
        const arg = parseExpression();
        consume(')');
        switch (id) {
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.tan(arg);
          case 'asin':
            return Math.asin(arg);
          case 'acos':
            return Math.acos(arg);
          case 'atan':
            return Math.atan(arg);
          case 'sqrt':
            return Math.sqrt(arg);
          case 'abs':
            return Math.abs(arg);
          case 'log':
            return Math.log10(arg);
          case 'ln':
            return Math.log(arg);
          case 'exp':
            return Math.exp(arg);
          case 'floor':
            return Math.floor(arg);
          case 'ceil':
            return Math.ceil(arg);
          default:
            throw new Error(`Unknown function: ${id}`);
        }
      }
      throw new Error(`Unknown identifier: ${id}`);
    }

    throw new Error('Invalid expression syntax');
  }

  if (!expr) return NaN;
  const result = parseExpression();
  if (pos !== expr.length) {
    throw new Error('Unexpected trailing input');
  }
  return result;
}

/**
 * Parses and solves linear equations in one variable x (e.g. "2x + 5 = 15", "3x - 7 = 2x + 1").
 */
export function solveLinearEquation(equation: string): LinearSolution {
  const cleaned = equation.replace(/\s+/g, '').replace(/−/g, '-');
  const parts = cleaned.split('=');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      ok: false,
      equation,
      a: 0,
      b: 0,
      c: 0,
      steps: [],
      error: 'Please enter a valid equation with one "=" sign, e.g., 2x + 5 = 15.',
    };
  }

  const parseLinearSide = (side: string): { coeff: number; constant: number } | null => {
    const normalized = side.replace(/-/g, '+-');
    const tokens = normalized.split('+').filter(Boolean);
    let coeff = 0;
    let constant = 0;
    for (const token of tokens) {
      if (token.includes('x')) {
        if (/x\^/.test(token)) return null;
        const cStr = token.replace('x', '');
        if (cStr === '' || cStr === '+') coeff += 1;
        else if (cStr === '-') coeff -= 1;
        else {
          const val = Number(cStr);
          if (!Number.isFinite(val)) return null;
          coeff += val;
        }
      } else {
        const val = Number(token);
        if (!Number.isFinite(val)) return null;
        constant += val;
      }
    }
    return { coeff, constant };
  };

  const left = parseLinearSide(parts[0]);
  const right = parseLinearSide(parts[1]);
  if (!left || !right) {
    return {
      ok: false,
      equation,
      a: 0,
      b: 0,
      c: 0,
      steps: [],
      error: 'Enter a simple linear equation in x (e.g., 2x + 5 = 15).',
    };
  }

  const a = left.coeff - right.coeff;
  const b = left.constant;
  const c = right.constant;
  const rhs = c - b;

  if (Math.abs(a) < 1e-12) {
    return {
      ok: false,
      equation,
      a,
      b,
      c,
      steps: [],
      error:
        Math.abs(rhs) < 1e-12
          ? 'Infinite solutions: both sides are identical.'
          : 'No solution: this equation is inconsistent.',
    };
  }

  const x = rhs / a;
  const steps = [
    `Start with the equation: ${equation.trim()}`,
    right.coeff !== 0
      ? `Move x-terms to the left: (${formatNum(left.coeff)} - ${formatNum(right.coeff)})x = ${formatNum(c)} - (${formatNum(b)})`
      : `Move constant ${formatNum(b)} to the right (sign changes): ${formatNum(a)}x = ${formatNum(c)} ${b >= 0 ? '-' : '+'} ${formatNum(Math.abs(b))}`,
    `Simplify the right-hand side: ${formatNum(a)}x = ${formatNum(rhs)}`,
    `Divide both sides by ${formatNum(a)}: x = ${formatNum(rhs)} / ${formatNum(a)} = ${formatNum(x)}`,
  ];

  const lhsCheck = left.coeff * x + left.constant;
  const rhsCheck = right.coeff * x + right.constant;

  return {
    ok: true,
    equation: equation.trim(),
    a,
    b,
    c,
    x,
    steps,
    verification: `Check: LHS = ${formatNum(lhsCheck)}, RHS = ${formatNum(rhsCheck)} (Matched)`,
  };
}

/**
 * Solves quadratic equations ax^2 + bx + c = 0.
 */
export function solveQuadratic(a: number, b: number, c: number): QuadraticSolution {
  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || Math.abs(a) < 1e-12) {
    return {
      ok: false,
      a,
      b,
      c,
      discriminant: 0,
      roots: [],
      nature: 'real_distinct',
      steps: [],
      error: 'Coefficient "a" must be non-zero for a quadratic equation.',
    };
  }

  const d = b * b - 4 * a * c;
  const steps = [
    `Equation: ${formatNum(a)}x² ${b >= 0 ? '+' : '-'} ${formatNum(Math.abs(b))}x ${c >= 0 ? '+' : '-'} ${formatNum(Math.abs(c))} = 0`,
    `Discriminant D = b² - 4ac = (${formatNum(b)})² - 4(${formatNum(a)})(${formatNum(c)}) = ${formatNum(d)}`,
  ];

  if (d > 1e-12) {
    const sqrtD = Math.sqrt(d);
    const r1 = (-b + sqrtD) / (2 * a);
    const r2 = (-b - sqrtD) / (2 * a);
    steps.push(`Since D > 0, there are 2 distinct real roots: x = (-b ± √D) / 2a`);
    steps.push(`x₁ = (${formatNum(-b)} + ${formatNum(sqrtD)}) / ${formatNum(2 * a)} = ${formatNum(r1)}`);
    steps.push(`x₂ = (${formatNum(-b)} - ${formatNum(sqrtD)}) / ${formatNum(2 * a)} = ${formatNum(r2)}`);
    return {
      ok: true,
      a,
      b,
      c,
      discriminant: d,
      roots: [formatNum(r1), formatNum(r2)],
      nature: 'real_distinct',
      steps,
    };
  }

  if (Math.abs(d) <= 1e-12) {
    const r = -b / (2 * a);
    steps.push(`Since D = 0, there is 1 repeated real root: x = -b / 2a = ${formatNum(r)}`);
    return {
      ok: true,
      a,
      b,
      c,
      discriminant: 0,
      roots: [formatNum(r)],
      nature: 'real_equal',
      steps,
    };
  }

  const realPart = -b / (2 * a);
  const imagPart = Math.sqrt(Math.abs(d)) / (2 * Math.abs(a));
  steps.push(`Since D < 0, there are 2 complex conjugate roots.`);
  steps.push(`x = ${formatNum(realPart)} ± ${formatNum(imagPart)}i`);
  return {
    ok: true,
    a,
    b,
    c,
    discriminant: d,
    roots: [
      `${formatNum(realPart)} + ${formatNum(imagPart)}i`,
      `${formatNum(realPart)} - ${formatNum(imagPart)}i`,
    ],
    nature: 'complex',
    steps,
  };
}

/**
 * Checks common transposition/sign mistakes on linear equation student attempts.
 */
export function detectLinearMistake(
  equation: string,
  studentAnswerX: number,
): MistakeCheckResult {
  const solved = solveLinearEquation(equation);
  if (!solved.ok || solved.x === undefined) {
    return {
      hasMistake: false,
      message: solved.error || 'Could not parse equation.',
      correctSteps: [],
      rule: 'Check that the equation is in the form ax + b = c.',
    };
  }

  if (Math.abs(studentAnswerX - solved.x) < 1e-3) {
    return {
      hasMistake: false,
      message: `Great work! x = ${formatNum(solved.x)} satisfies the equation.`,
      correctSteps: solved.steps,
      rule: 'Always verify by substituting x back into the original equation.',
    };
  }

  const signFlipX = (solved.c + solved.b) / solved.a;
  if (Math.abs(studentAnswerX - signFlipX) < 1e-3 && Math.abs(solved.b) > 0) {
    return {
      hasMistake: true,
      stepNumber: 2,
      message: `Your mistake is in Step 2: you kept the same sign when moving ${formatNum(Math.abs(solved.b))} across the '=' sign (${formatNum(solved.c)} ${solved.b >= 0 ? '+' : '-'} ${formatNum(Math.abs(solved.b))} instead of ${formatNum(solved.c)} ${solved.b >= 0 ? '-' : '+'} ${formatNum(Math.abs(solved.b))}).`,
      correctSteps: solved.steps,
      rule: 'When moving a term to the opposite side of "=", its sign always reverses.',
    };
  }

  const forgotDivideX = solved.c - solved.b;
  if (Math.abs(studentAnswerX - forgotDivideX) < 1e-3 && Math.abs(solved.a - 1) > 1e-3) {
    return {
      hasMistake: true,
      stepNumber: 3,
      message: `Your mistake is in Step 3: you forgot to divide both sides by the coefficient ${formatNum(solved.a)}.`,
      correctSteps: solved.steps,
      rule: 'To isolate x, divide both sides by the number multiplying x.',
    };
  }

  return {
    hasMistake: true,
    message: `Your final value x = ${formatNum(studentAnswerX)} does not balance the equation. The verified answer is x = ${formatNum(solved.x)}.`,
    correctSteps: solved.steps,
    rule: 'Substitute your answer back into the Left-Hand Side to confirm it matches the Right-Hand Side.',
  };
}

/**
 * Samples (x, y) points for the SVG Graph Plotter.
 */
export function sampleFunctionPoints(
  expression: string,
  xMin: number,
  xMax: number,
  steps = 160,
): Array<{ x: number; y: number | null }> {
  const pts: Array<{ x: number; y: number | null }> = [];
  const step = (xMax - xMin) / steps;
  for (let i = 0; i <= steps; i++) {
    const x = xMin + i * step;
    try {
      const y = evaluateMathExpression(expression, x);
      pts.push({ x, y: Number.isFinite(y) && Math.abs(y) < 1e4 ? y : null });
    } catch {
      pts.push({ x, y: null });
    }
  }
  return pts;
}

export interface UnitCategory {
  id: string;
  label: string;
  units: Record<string, { label: string; toBase: (v: number) => number; fromBase: (v: number) => number }>;
}

export const UNIT_CATEGORIES: UnitCategory[] = [
  {
    id: 'length',
    label: 'Length',
    units: {
      mm: { label: 'Millimeter (mm)', toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
      cm: { label: 'Centimeter (cm)', toBase: (v) => v / 100, fromBase: (v) => v * 100 },
      m: { label: 'Meter (m)', toBase: (v) => v, fromBase: (v) => v },
      km: { label: 'Kilometer (km)', toBase: (v) => v * 1000, fromBase: (v) => v / 1000 },
      inch: { label: 'Inch (in)', toBase: (v) => v * 0.0254, fromBase: (v) => v / 0.0254 },
      ft: { label: 'Foot (ft)', toBase: (v) => v * 0.3048, fromBase: (v) => v / 0.3048 },
    },
  },
  {
    id: 'mass',
    label: 'Mass',
    units: {
      mg: { label: 'Milligram (mg)', toBase: (v) => v / 1e6, fromBase: (v) => v * 1e6 },
      g: { label: 'Gram (g)', toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
      kg: { label: 'Kilogram (kg)', toBase: (v) => v, fromBase: (v) => v },
      q: { label: 'Quintal (q)', toBase: (v) => v * 100, fromBase: (v) => v / 100 },
      lb: { label: 'Pound (lb)', toBase: (v) => v * 0.45359237, fromBase: (v) => v / 0.45359237 },
    },
  },
  {
    id: 'temperature',
    label: 'Temperature',
    units: {
      c: { label: 'Celsius (°C)', toBase: (v) => v, fromBase: (v) => v },
      f: { label: 'Fahrenheit (°F)', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (v * 9) / 5 + 32 },
      k: { label: 'Kelvin (K)', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    },
  },
  {
    id: 'energy',
    label: 'Energy & Work',
    units: {
      j: { label: 'Joule (J)', toBase: (v) => v, fromBase: (v) => v },
      kj: { label: 'Kilojoule (kJ)', toBase: (v) => v * 1000, fromBase: (v) => v / 1000 },
      cal: { label: 'Calorie (cal)', toBase: (v) => v * 4.184, fromBase: (v) => v / 4.184 },
      kwh: { label: 'Kilowatt-hour (kWh)', toBase: (v) => v * 3.6e6, fromBase: (v) => v / 3.6e6 },
    },
  },
  {
    id: 'speed',
    label: 'Speed',
    units: {
      ms: { label: 'm/s', toBase: (v) => v, fromBase: (v) => v },
      kmh: { label: 'km/h', toBase: (v) => v / 3.6, fromBase: (v) => v * 3.6 },
      mph: { label: 'mph', toBase: (v) => v * 0.44704, fromBase: (v) => v / 0.44704 },
    },
  },
];

export function convertUnit(
  categoryId: string,
  fromUnit: string,
  toUnit: string,
  value: number,
): number {
  const cat = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat || !cat.units[fromUnit] || !cat.units[toUnit] || !Number.isFinite(value)) {
    return NaN;
  }
  const base = cat.units[fromUnit].toBase(value);
  return cat.units[toUnit].fromBase(base);
}
