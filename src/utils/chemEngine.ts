// Deterministic chemical equation balancer using exact rational Gaussian elimination

interface Frac {
  n: bigint;
  d: bigint;
}

function absBig(x: bigint): bigint {
  return x < 0n ? -x : x;
}

function gcdBig(a: bigint, b: bigint): bigint {
  a = absBig(a);
  b = absBig(b);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a === 0n ? 1n : a;
}

function lcmBig(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 1n;
  return absBig(a / gcdBig(a, b) * b);
}

function mkFrac(n: bigint, d = 1n): Frac {
  if (d === 0n) throw new Error('Division by zero');
  if (n === 0n) return { n: 0n, d: 1n };
  const sign = d < 0n ? -1n : 1n;
  const g = gcdBig(n, d);
  return { n: (n * sign) / g, d: absBig(d) / g };
}

const fAdd = (a: Frac, b: Frac): Frac => mkFrac(a.n * b.d + b.n * a.d, a.d * b.d);
const fSub = (a: Frac, b: Frac): Frac => mkFrac(a.n * b.d - b.n * a.d, a.d * b.d);
const fMul = (a: Frac, b: Frac): Frac => mkFrac(a.n * b.n, a.d * b.d);
const fDiv = (a: Frac, b: Frac): Frac => mkFrac(a.n * b.d, a.d * b.n);

export function parseChemicalFormula(formula: string): Record<string, number> {
  const clean = formula.replace(/\s+/g, '');
  if (!clean || !/^[A-Za-z0-9()]+$/.test(clean)) {
    throw new Error(`Invalid chemical formula: "${formula}"`);
  }

  const stack: Array<Record<string, number>> = [{}];
  let i = 0;

  while (i < clean.length) {
    const ch = clean[i];
    if (ch === '(') {
      stack.push({});
      i += 1;
    } else if (ch === ')') {
      if (stack.length === 1) throw new Error(`Unmatched ")" in "${formula}"`);
      i += 1;
      const numMatch = clean.slice(i).match(/^\d+/);
      const mult = numMatch ? Number(numMatch[0]) : 1;
      if (numMatch) i += numMatch[0].length;
      const top = stack.pop()!;
      const cur = stack[stack.length - 1];
      for (const [el, count] of Object.entries(top)) {
        cur[el] = (cur[el] || 0) + count * mult;
      }
    } else if (/[A-Z]/.test(ch)) {
      const match = clean.slice(i).match(/^([A-Z][a-z]*)(\d*)/);
      if (!match) throw new Error(`Invalid token near "${clean.slice(i)}"`);
      const el = match[1];
      const count = match[2] ? Number(match[2]) : 1;
      const cur = stack[stack.length - 1];
      cur[el] = (cur[el] || 0) + count;
      i += match[0].length;
    } else {
      throw new Error(`Unexpected character "${ch}" in "${formula}"`);
    }
  }

  if (stack.length !== 1) throw new Error(`Unclosed "(" in "${formula}"`);
  return stack[0];
}

export interface BalancedEquationResult {
  ok: boolean;
  balanced?: string;
  reactants?: Array<{ formula: string; coefficient: number }>;
  products?: Array<{ formula: string; coefficient: number }>;
  elements?: string[];
  error?: string;
}

export function balanceChemicalEquation(input: string): BalancedEquationResult {
  const normalized = input.replace(/→|-->|=>/g, '->').trim();
  const sides = normalized.split('->');
  if (sides.length !== 2) {
    return { ok: false, error: 'Use "->" to separate reactants and products, e.g., H2 + O2 -> H2O.' };
  }

  const leftFormulas = sides[0].split('+').map((s) => s.trim().replace(/^\d+/, '')).filter(Boolean);
  const rightFormulas = sides[1].split('+').map((s) => s.trim().replace(/^\d+/, '')).filter(Boolean);

  if (leftFormulas.length === 0 || rightFormulas.length === 0) {
    return { ok: false, error: 'Include at least one reactant and one product.' };
  }

  try {
    const parsedLeft = leftFormulas.map(parseChemicalFormula);
    const parsedRight = rightFormulas.map(parseChemicalFormula);

    const elementSet = new Set<string>();
    [...parsedLeft, ...parsedRight].forEach((m) => Object.keys(m).forEach((el) => elementSet.add(el)));
    const elements = Array.from(elementSet).sort();

    const cols = leftFormulas.length + rightFormulas.length;
    const rows = elements.length;

    // Build matrix A where A[row][col] * coeff = 0
    const matrix: Frac[][] = elements.map((el) => {
      const row: Frac[] = [];
      for (const comp of parsedLeft) row.push(mkFrac(BigInt(comp[el] || 0)));
      for (const comp of parsedRight) row.push(mkFrac(BigInt(-(comp[el] || 0))));
      return row;
    });

    // RREF over exact rationals
    let pivotRow = 0;
    const pivotCols: number[] = [];
    for (let col = 0; col < cols && pivotRow < rows; col++) {
      let sel = pivotRow;
      while (sel < rows && matrix[sel][col].n === 0n) sel += 1;
      if (sel === rows) continue;
      [matrix[pivotRow], matrix[sel]] = [matrix[sel], matrix[pivotRow]];
      const pv = matrix[pivotRow][col];
      for (let j = col; j < cols; j++) {
        matrix[pivotRow][j] = fDiv(matrix[pivotRow][j], pv);
      }
      for (let r = 0; r < rows; r++) {
        if (r === pivotRow || matrix[r][col].n === 0n) continue;
        const factor = matrix[r][col];
        for (let j = col; j < cols; j++) {
          matrix[r][j] = fSub(matrix[r][j], fMul(factor, matrix[pivotRow][j]));
        }
      }
      pivotCols.push(col);
      pivotRow += 1;
    }

    const freeCols: number[] = [];
    for (let c = 0; c < cols; c++) {
      if (!pivotCols.includes(c)) freeCols.push(c);
    }
    if (freeCols.length === 0) {
      return { ok: false, error: 'This equation cannot be balanced with positive integer coefficients.' };
    }

    const vec: Frac[] = Array.from({ length: cols }, () => mkFrac(0n));
    vec[freeCols[0]] = mkFrac(1n);
    for (let i = pivotCols.length - 1; i >= 0; i--) {
      const pc = pivotCols[i];
      let sum = mkFrac(0n);
      for (let c = pc + 1; c < cols; c++) {
        sum = fAdd(sum, fMul(matrix[i][c], vec[c]));
      }
      vec[pc] = mkFrac(-sum.n, sum.d);
    }

    let commonDen = 1n;
    for (const f of vec) commonDen = lcmBig(commonDen, f.d);
    let ints = vec.map((f) => (f.n * commonDen) / f.d);
    if (ints.every((v) => v <= 0n)) ints = ints.map((v) => -v);

    if (ints.some((v) => v <= 0n)) {
      return { ok: false, error: 'Check your formulas — could not find positive integer coefficients.' };
    }

    let g = ints[0];
    for (const v of ints.slice(1)) g = gcdBig(g, v);
    const coeffs = ints.map((v) => Number(v / g));

    const reactants = leftFormulas.map((formula, idx) => ({
      formula,
      coefficient: coeffs[idx],
    }));
    const products = rightFormulas.map((formula, idx) => ({
      formula,
      coefficient: coeffs[leftFormulas.length + idx],
    }));

    const fmtSide = (items: Array<{ formula: string; coefficient: number }>) =>
      items.map((x) => `${x.coefficient === 1 ? '' : x.coefficient}${x.formula}`).join(' + ');

    return {
      ok: true,
      balanced: `${fmtSide(reactants)} → ${fmtSide(products)}`,
      reactants,
      products,
      elements,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to parse chemical equation.',
    };
  }
}
