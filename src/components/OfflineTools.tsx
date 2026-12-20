import { useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { PERIODIC_ELEMENTS, PHYSICS_FORMULAS, type PeriodicElement } from '../data/curriculum';
import { loadCustomFormulas, safeId, saveCustomFormulas } from '../lib/storage';
import type { CustomFormula, Language } from '../types/app';
import { balanceChemicalEquation } from '../utils/chemEngine';
import {
  convertUnit,
  detectLinearMistake,
  evaluateMathExpression,
  sampleFunctionPoints,
  solveLinearEquation,
  solveQuadratic,
  UNIT_CATEGORIES,
} from '../utils/mathEngine';

export function ScientificCalculatorTool() {
  const [expr, setExpr] = useState('sqrt(144) + 3^2');
  const [history, setHistory] = useState<Array<{ expr: string; result: string }>>([]);

  const liveResult = useMemo(() => {
    try {
      const val = evaluateMathExpression(expr);
      return Number.isFinite(val) ? String(Number(val.toFixed(6))) : 'Undefined';
    } catch {
      return 'Invalid syntax';
    }
  }, [expr]);

  const keys = [
    '7', '8', '9', '/', 'sqrt(',
    '4', '5', '6', '*', '^',
    '1', '2', '3', '-', '(',
    '0', '.', 'pi', '+', ')',
    'sin(', 'cos(', 'tan(', 'log(', 'abs(',
  ];

  return (
    <div className="space-y-4">
      <div className="p-4" style={{ background: 'var(--code)', border: '2px solid var(--border-strong)' }}>
        <label htmlFor="calc-expr" className="pt-label block mb-1">
          EXPRESSION (SIN, COS, TAN, SQRT, LOG, ABS, PI)
        </label>
        <input
          id="calc-expr"
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          className="w-full text-lg bg-transparent outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
        <p className="mt-2 text-2xl font-bold tabular-nums" style={{ color: 'var(--gold)' }}>
          = {liveResult}
        </p>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setExpr((prev) => prev + k)}
            className="py-2.5 px-2 text-xs font-bold cursor-pointer"
            style={{
              background: 'var(--panel)',
              color: 'var(--text-primary)',
              border: '2px solid var(--border)',
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setExpr('')} className="pt-btn pt-btn-quiet text-[11px]">
          CLEAR
        </button>
        <button type="button" onClick={() => setExpr((prev) => prev.slice(0, -1))} className="pt-btn pt-btn-quiet text-[11px]">
          BACKSPACE
        </button>
        <button
          type="button"
          onClick={() => {
            if (expr.trim() && liveResult !== 'Invalid syntax') {
              setHistory((prev) => [{ expr, result: liveResult }, ...prev.slice(0, 6)]);
            }
          }}
          className="pt-btn pt-btn-primary text-[11px]"
        >
          LOG RESULT
        </button>
      </div>

      {history.length > 0 && (
        <div className="pt-3 space-y-1" style={{ borderTop: '2px solid var(--border)' }}>
          {history.map((h, i) => (
            <p key={i} className="text-xs tabular-nums" style={{ color: 'var(--secondary)' }}>
              {h.expr} = <span style={{ color: 'var(--gold)' }}>{h.result}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function UnitConverterTool() {
  const [catId, setCatId] = useState(UNIT_CATEGORIES[0].id);
  const category = UNIT_CATEGORIES.find((c) => c.id === catId) || UNIT_CATEGORIES[0];
  const unitKeys = Object.keys(category.units);
  const [fromUnit, setFromUnit] = useState(unitKeys[2] || unitKeys[0]);
  const [toUnit, setToUnit] = useState(unitKeys[3] || unitKeys[1]);
  const [value, setValue] = useState('1');

  const safeFrom = category.units[fromUnit] ? fromUnit : unitKeys[0];
  const safeTo = category.units[toUnit] ? toUnit : unitKeys[1] || unitKeys[0];
  const output = convertUnit(catId, safeFrom, safeTo, Number(value));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {UNIT_CATEGORIES.map((c) => {
          const active = catId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCatId(c.id);
                const keys = Object.keys(c.units);
                setFromUnit(keys[0]);
                setToUnit(keys[1] || keys[0]);
              }}
              className="px-3 py-1.5 text-[10.5px] font-bold uppercase cursor-pointer"
              style={{
                background: active ? 'var(--gold)' : 'var(--panel)',
                color: active ? 'var(--gold-fg)' : 'var(--text-primary)',
                border: '2px solid var(--border-strong)',
              }}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label htmlFor="unit-val" className="pt-label block mb-1">VALUE</label>
          <input id="unit-val" type="number" value={value} onChange={(e) => setValue(e.target.value)} className="pt-input tabular-nums" />
        </div>
        <div>
          <label htmlFor="unit-from" className="pt-label block mb-1">FROM</label>
          <select id="unit-from" value={safeFrom} onChange={(e) => setFromUnit(e.target.value)} className="pt-input">
            {Object.entries(category.units).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="unit-to" className="pt-label block mb-1">TO</label>
          <select id="unit-to" value={safeTo} onChange={(e) => setToUnit(e.target.value)} className="pt-input">
            {Object.entries(category.units).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
          </select>
        </div>
      </div>

      <div className="p-4" style={{ background: 'var(--code)', border: '2px solid var(--border-strong)' }}>
        <p className="pt-label">CONVERTED RESULT</p>
        <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color: 'var(--success)' }}>
          {Number.isFinite(output) ? `${Number(output.toFixed(6))} ${safeTo}` : 'Enter a valid number'}
        </p>
      </div>
    </div>
  );
}

export function EquationSolverTool() {
  const [eqType, setEqType] = useState<'linear' | 'quadratic'>('linear');
  const [linearEq, setLinearEq] = useState('2x + 5 = 15');
  const [studentX, setStudentX] = useState('10');
  const [qa, setQa] = useState('1');
  const [qb, setQb] = useState('-5');
  const [qc, setQc] = useState('6');

  const linearRes = useMemo(() => solveLinearEquation(linearEq), [linearEq]);
  const mistakeRes = useMemo(() => {
    const val = Number(studentX);
    if (!Number.isFinite(val)) return null;
    return detectLinearMistake(linearEq, val);
  }, [linearEq, studentX]);
  const quadRes = useMemo(() => solveQuadratic(Number(qa), Number(qb), Number(qc)), [qa, qb, qc]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setEqType('linear')}
          className={`pt-btn text-[10.5px] ${eqType === 'linear' ? 'pt-btn-gold' : 'pt-btn-quiet'}`}
        >
          LINEAR &amp; MISTAKE CHECK
        </button>
        <button
          type="button"
          onClick={() => setEqType('quadratic')}
          className={`pt-btn text-[10.5px] ${eqType === 'quadratic' ? 'pt-btn-gold' : 'pt-btn-quiet'}`}
        >
          QUADRATIC (ax² + bx + c = 0)
        </button>
      </div>

      {eqType === 'linear' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="linear-eq" className="pt-label block mb-1">EQUATION</label>
              <input id="linear-eq" type="text" value={linearEq} onChange={(e) => setLinearEq(e.target.value)} className="pt-input" />
            </div>
            <div>
              <label htmlFor="student-x" className="pt-label block mb-1">YOUR x</label>
              <input id="student-x" type="number" step="any" value={studentX} onChange={(e) => setStudentX(e.target.value)} className="pt-input tabular-nums" />
            </div>
          </div>

          {!linearRes.ok ? (
            <p className="text-xs font-bold" style={{ color: 'var(--danger)' }}>{linearRes.error}</p>
          ) : (
            <div className="space-y-3">
              {mistakeRes && (
                <div
                  className="p-4 text-[12.5px]"
                  style={{
                    background: 'var(--panel)',
                    border: `2px solid ${mistakeRes.hasMistake ? 'var(--coral)' : 'var(--success)'}`,
                  }}
                >
                  <p className="font-bold" style={{ color: mistakeRes.hasMistake ? 'var(--coral)' : 'var(--success)' }}>
                    {mistakeRes.message}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--secondary)' }}>
                    Rule: {mistakeRes.rule}
                  </p>
                </div>
              )}

              <div className="p-4 space-y-2" style={{ background: 'var(--code)', border: '2px solid var(--border)' }}>
                <p className="pt-label" style={{ color: 'var(--gold)' }}>STEP-BY-STEP SOLUTION</p>
                <ol className="list-decimal pl-5 space-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                  {linearRes.steps.map((st, idx) => <li key={idx}>{st}</li>)}
                </ol>
                <p className="text-[11px] pt-1" style={{ color: 'var(--cyan)' }}>{linearRes.verification}</p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="quad-a" className="pt-label block mb-1">a (x²)</label>
              <input id="quad-a" type="number" step="any" value={qa} onChange={(e) => setQa(e.target.value)} className="pt-input tabular-nums" />
            </div>
            <div>
              <label htmlFor="quad-b" className="pt-label block mb-1">b (x)</label>
              <input id="quad-b" type="number" step="any" value={qb} onChange={(e) => setQb(e.target.value)} className="pt-input tabular-nums" />
            </div>
            <div>
              <label htmlFor="quad-c" className="pt-label block mb-1">c</label>
              <input id="quad-c" type="number" step="any" value={qc} onChange={(e) => setQc(e.target.value)} className="pt-input tabular-nums" />
            </div>
          </div>

          {!quadRes.ok ? (
            <p className="text-xs font-bold" style={{ color: 'var(--danger)' }}>{quadRes.error}</p>
          ) : (
            <div className="p-4 space-y-2" style={{ background: 'var(--code)', border: '2px solid var(--border)' }}>
              <p className="text-lg font-bold tabular-nums" style={{ color: 'var(--gold)' }}>
                Roots: {quadRes.roots.join(', ')}
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-xs">
                {quadRes.steps.map((s, i) => <li key={i}>{s}</li>)}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function GraphPlotterTool() {
  const [expression, setExpression] = useState('x^2 - 4');
  const [xRange, setXRange] = useState(6);

  const width = 560;
  const height = 300;
  const pad = 28;
  const xMin = -xRange;
  const xMax = xRange;
  const points = useMemo(() => sampleFunctionPoints(expression, xMin, xMax, 180), [expression, xMin, xMax]);

  const finiteYs = points.map((p) => p.y).filter((v): v is number => v !== null && Math.abs(v) < 100);
  const yMin = (finiteYs.length ? Math.min(-2, ...finiteYs) : -6) - 1;
  const yMax = (finiteYs.length ? Math.max(2, ...finiteYs) : 6) + 1;

  const toX = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * (width - pad * 2);
  const toY = (y: number) => height - pad - ((y - yMin) / (yMax - yMin)) * (height - pad * 2);

  const pathData = useMemo(() => {
    let d = '';
    let started = false;
    for (const p of points) {
      if (p.y === null || p.y < yMin - 20 || p.y > yMax + 20) {
        started = false;
        continue;
      }
      const px = toX(p.x).toFixed(2);
      const py = toY(p.y).toFixed(2);
      d += started ? ` L ${px} ${py}` : `M ${px} ${py}`;
      started = true;
    }
    return d;
  }, [points, yMin, yMax, xMin, xMax]);

  const axisX = toX(0);
  const axisY = toY(0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div className="sm:col-span-2">
          <label htmlFor="graph-expr" className="pt-label block mb-1">FUNCTION f(x)</label>
          <input id="graph-expr" type="text" value={expression} onChange={(e) => setExpression(e.target.value)} className="pt-input" />
        </div>
        <div>
          <label htmlFor="graph-range" className="pt-label block mb-1">DOMAIN ±{xRange}</label>
          <input id="graph-range" type="range" min={2} max={15} step={1} value={xRange} onChange={(e) => setXRange(Number(e.target.value))} className="w-full" style={{ accentColor: 'var(--coral)' }} />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['x^2 - 4', '2x + 1', 'sin(x)', 'x^3 - 3x', 'abs(x)'].map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setExpression(preset)}
            className="px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', color: 'var(--text-primary)' }}
          >
            {preset}
          </button>
        ))}
      </div>

      <div className="p-2" style={{ background: 'var(--wb-bg)', border: '2px solid var(--border)' }}>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-[640px] mx-auto block" role="img" aria-label={`Graph of f(x) = ${expression}`}>
          <rect x={pad} y={pad} width={width - pad * 2} height={height - pad * 2} fill="none" stroke="var(--border)" />
          {axisY >= pad && axisY <= height - pad && (
            <line x1={pad} y1={axisY} x2={width - pad} y2={axisY} stroke="var(--wb-muted)" strokeWidth="1.5" />
          )}
          {axisX >= pad && axisX <= width - pad && (
            <line x1={axisX} y1={pad} x2={axisX} y2={height - pad} stroke="var(--wb-muted)" strokeWidth="1.5" />
          )}
          {pathData && (
            <path d={pathData} fill="none" stroke="var(--wb-forest)" strokeWidth="3" />
          )}
          <text x={width - pad - 4} y={Math.min(height - pad - 6, Math.max(pad + 12, axisY - 6))} fontSize="11" fill="var(--wb-ink)" textAnchor="end" fontFamily="var(--font-mono-ui)">x</text>
          <text x={Math.min(width - pad - 8, Math.max(pad + 8, axisX + 6))} y={pad + 12} fontSize="11" fill="var(--wb-ink)" fontFamily="var(--font-mono-ui)">y</text>
        </svg>
      </div>
    </div>
  );
}

export function ChemBalancerTool() {
  const [equation, setEquation] = useState('Fe + O2 -> Fe2O3');
  const result = useMemo(() => balanceChemicalEquation(equation), [equation]);

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="chem-eq" className="pt-label block mb-1">
          UNBALANCED EQUATION (USE -&gt;)
        </label>
        <input id="chem-eq" type="text" value={equation} onChange={(e) => setEquation(e.target.value)} className="pt-input" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['H2 + O2 -> H2O', 'Fe + O2 -> Fe2O3', 'C3H8 + O2 -> CO2 + H2O', 'Ca(OH)2 + HCl -> CaCl2 + H2O', 'Al + HCl -> AlCl3 + H2'].map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => setEquation(ex)}
            className="px-2.5 py-1 text-[10.5px] font-bold cursor-pointer"
            style={{ background: 'var(--panel)', border: '1.5px solid var(--border)', color: 'var(--text-primary)' }}
          >
            {ex}
          </button>
        ))}
      </div>

      {result.ok ? (
        <div className="p-4" style={{ background: 'var(--code)', border: '2px solid var(--success)' }}>
          <p className="pt-label" style={{ color: 'var(--success)' }}>BALANCED EQUATION</p>
          <p className="mt-1 text-xl sm:text-2xl font-bold" style={{ color: 'var(--gold)' }}>
            {result.balanced}
          </p>
          <p className="mt-2 text-xs" style={{ color: 'var(--secondary)' }}>
            Conserved: {result.elements?.join(', ')}
          </p>
        </div>
      ) : (
        <p className="text-xs font-bold" style={{ color: 'var(--danger)' }}>{result.error}</p>
      )}
    </div>
  );
}

export function PeriodicTableTool() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<PeriodicElement>(PERIODIC_ELEMENTS[5]);

  const filtered = PERIODIC_ELEMENTS.filter((el) =>
    `${el.number} ${el.symbol} ${el.name} ${el.category}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <span
          className="pointer-events-none absolute inset-y-0 left-0 w-10 flex items-center justify-center"
          style={{ color: 'var(--text-muted)' }}
        >
          <Search className="w-4 h-4" />
        </span>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search element..."
          className="pt-input pt-input-search"
        />
      </div>

      <div className="p-4 flex flex-wrap items-center justify-between gap-4" style={{ background: 'var(--code)', border: '2px solid var(--border-strong)' }}>
        <div>
          <p className="pt-label">ATOMIC #{selected.number} // GROUP {selected.group}</p>
          <p className="text-xl font-bold" style={{ color: 'var(--gold)' }}>
            {selected.symbol} — {selected.name}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs" style={{ color: 'var(--cyan)' }}>{selected.category}</p>
          <p className="text-sm font-bold tabular-nums">Mass: {selected.mass} u</p>
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 gap-2">
        {filtered.map((el) => {
          const active = selected.number === el.number;
          return (
            <button
              key={el.number}
              type="button"
              onClick={() => setSelected(el)}
              className="p-2 text-left cursor-pointer"
              style={{
                background: active ? 'var(--gold)' : 'var(--panel)',
                color: active ? 'var(--gold-fg)' : 'var(--text-primary)',
                border: '2px solid var(--border-strong)',
              }}
            >
              <span className="block text-[9.5px] opacity-75 tabular-nums">{el.number}</span>
              <span className="block text-sm font-bold">{el.symbol}</span>
              <span className="block text-[9.5px] truncate opacity-80">{el.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PhysicsFormulaExplorerTool({ language }: { language: Language }) {
  const [query, setQuery] = useState('');
  const [customFormulas, setCustomFormulas] = useState<CustomFormula[]>(() => loadCustomFormulas());
  const [adding, setAdding] = useState(false);
  const [fName, setFName] = useState('');
  const [fTopic, setFTopic] = useState('Mathematics');
  const [fEq, setFEq] = useState('');
  const [fVars, setFVars] = useState('');
  const [fUnit, setFUnit] = useState('');
  const [fNote, setFNote] = useState('');

  const handleAddFormula = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fName.trim() || !fEq.trim()) return;
    const item: CustomFormula = {
      id: safeId('frm'),
      name: fName.trim().slice(0, 80),
      topic: fTopic.trim().slice(0, 60) || 'Custom',
      equation: fEq.trim().slice(0, 120),
      variables: fVars.trim().slice(0, 160) || 'Custom variables',
      unit: fUnit.trim().slice(0, 40) || 'SI Unit',
      note: fNote.trim().slice(0, 240) || 'Personal study formula',
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...customFormulas];
    setCustomFormulas(next);
    saveCustomFormulas(next);
    setFName('');
    setFEq('');
    setFVars('');
    setFUnit('');
    setFNote('');
    setAdding(false);
  };

  const handleDeleteFormula = (id: string) => {
    const next = customFormulas.filter((f) => f.id !== id);
    setCustomFormulas(next);
    saveCustomFormulas(next);
  };

  const qLower = query.toLowerCase();
  const filteredCustom = customFormulas.filter((f) =>
    `${f.name} ${f.topic} ${f.equation} ${f.variables} ${f.note}`.toLowerCase().includes(qLower)
  );
  const filtered = PHYSICS_FORMULAS.filter((f) =>
    `${f.name} ${f.topic} ${f.equation} ${f.variables}`.toLowerCase().includes(qLower)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <span
            className="pointer-events-none absolute inset-y-0 left-0 w-10 flex items-center justify-center"
            style={{ color: 'var(--text-muted)' }}
          >
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search built-in & custom formulas..."
            className="pt-input pt-input-search"
          />
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="pt-btn pt-btn-primary text-xs shrink-0"
        >
          {adding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{adding ? 'Cancel' : 'Add Own Formula'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleAddFormula}
          className="p-4 rounded-2xl space-y-3"
          style={{ background: 'var(--page)', border: '1px solid var(--border-strong)' }}
        >
          <span className="pt-label" style={{ color: 'var(--accent)' }}>
            Add Your Own Formula (Available Offline Anytime)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="Formula name (e.g., Lens Maker Formula)"
              className="pt-input text-xs"
              required
            />
            <input
              type="text"
              value={fTopic}
              onChange={(e) => setFTopic(e.target.value)}
              placeholder="Subject / Topic (e.g., Optics)"
              className="pt-input text-xs"
            />
            <input
              type="text"
              value={fUnit}
              onChange={(e) => setFUnit(e.target.value)}
              placeholder="Unit (e.g., Dioptre D / m)"
              className="pt-input text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={fEq}
              onChange={(e) => setFEq(e.target.value)}
              placeholder="Equation (e.g., 1/f = (n - 1)(1/R1 - 1/R2))"
              className="pt-input font-mono text-xs"
              required
            />
            <input
              type="text"
              value={fVars}
              onChange={(e) => setFVars(e.target.value)}
              placeholder="Variables (e.g., n = refractive index, R1, R2 = radii)"
              className="pt-input text-xs"
            />
          </div>
          <input
            type="text"
            value={fNote}
            onChange={(e) => setFNote(e.target.value)}
            placeholder="Memory trick / analogy (optional)"
            className="pt-input text-xs"
          />
          <div className="flex justify-end">
            <button type="submit" className="pt-btn pt-btn-primary text-xs">
              Save Formula
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filteredCustom.map((f) => (
          <div
            key={f.id}
            className="p-4 rounded-2xl space-y-1.5"
            style={{ background: 'var(--panel)', border: '1.5px solid var(--border-strong)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="pt-label" style={{ color: 'var(--accent)' }}>
                {f.topic} // {f.unit} · Custom
              </p>
              <button
                type="button"
                onClick={() => handleDeleteFormula(f.id)}
                aria-label={`Delete ${f.name}`}
                className="w-6 h-6 rounded-full inline-flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <h3 className="text-sm font-bold uppercase" style={{ color: 'var(--text-primary)' }}>
              {f.name}
            </h3>
            <p className="text-lg font-bold font-mono" style={{ color: 'var(--gold)' }}>
              {f.equation}
            </p>
            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
              {f.variables}
            </p>
            <p className="text-xs pt-1" style={{ color: 'var(--secondary)' }}>
              {f.note}
            </p>
          </div>
        ))}
        {filtered.map((f) => (
          <div key={f.id} className="p-4 rounded-2xl space-y-1.5" style={{ background: 'var(--panel)', border: '2px solid var(--border)' }}>
            <p className="pt-label">{f.topic} // {f.unit}</p>
            <h3 className="text-sm font-bold uppercase" style={{ color: 'var(--text-primary)' }}>{f.name}</h3>
            <p className="text-lg font-bold" style={{ color: 'var(--gold)' }}>{f.equation}</p>
            <p className="text-[11px]" style={{ color: 'var(--muted)' }}>{f.variables}</p>
            <p className="text-xs pt-1" style={{ color: 'var(--secondary)' }}>{f.analogy[language]}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
