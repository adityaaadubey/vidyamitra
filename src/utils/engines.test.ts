import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMathExpression,
  solveLinearEquation,
  solveQuadratic,
  detectLinearMistake,
  convertUnit,
  sampleFunctionPoints,
} from './mathEngine';
import { parseChemicalFormula, balanceChemicalEquation } from './chemEngine';

test('evaluateMathExpression parses arithmetic, powers, and functions safely', () => {
  assert.equal(evaluateMathExpression('2 + 3 * 4'), 14);
  assert.equal(evaluateMathExpression('(2 + 3) * 4'), 20);
  assert.equal(evaluateMathExpression('2x^2 - 4', 3), 14);
  assert.equal(evaluateMathExpression('sqrt(81) + abs(-5)'), 14);
  assert.ok(Math.abs(evaluateMathExpression('sin(pi / 2)') - 1) < 1e-9);
});

test('solveLinearEquation returns verified step-by-step solution', () => {
  const res = solveLinearEquation('2x + 5 = 15');
  assert.equal(res.ok, true);
  assert.equal(res.x, 5);
  assert.ok(res.steps.length >= 3);
  assert.ok(res.verification?.includes('Matched'));
});

test('solveLinearEquation handles variable on both sides', () => {
  const res = solveLinearEquation('5x - 3 = 2x + 9');
  assert.equal(res.ok, true);
  assert.equal(res.x, 4);
});

test('solveQuadratic handles distinct, equal, and complex roots', () => {
  const distinct = solveQuadratic(1, -5, 6);
  assert.equal(distinct.ok, true);
  assert.equal(distinct.nature, 'real_distinct');
  assert.deepEqual(distinct.roots, ['3', '2']);

  const equal = solveQuadratic(1, -4, 4);
  assert.equal(equal.nature, 'real_equal');
  assert.deepEqual(equal.roots, ['2']);

  const complex = solveQuadratic(1, 0, 1);
  assert.equal(complex.nature, 'complex');
  assert.equal(complex.roots.length, 2);
});

test('detectLinearMistake catches sign transposition error accurately', () => {
  const check = detectLinearMistake('2x + 5 = 15', 10);
  assert.equal(check.hasMistake, true);
  assert.equal(check.stepNumber, 2);
  assert.ok(check.message.includes('Step 2'));

  const correct = detectLinearMistake('2x + 5 = 15', 5);
  assert.equal(correct.hasMistake, false);
});

test('convertUnit converts length, mass, and temperature accurately', () => {
  assert.equal(convertUnit('length', 'km', 'm', 2.5), 2500);
  assert.ok(Math.abs(convertUnit('temperature', 'c', 'f', 100) - 212) < 1e-6);
  assert.equal(convertUnit('mass', 'q', 'kg', 3), 300);
});

test('sampleFunctionPoints returns finite samples for plotting', () => {
  const pts = sampleFunctionPoints('x^2 - 4', -2, 2, 4);
  assert.equal(pts.length, 5);
  assert.equal(pts[0].y, 0);
  assert.equal(pts[2].y, -4);
  assert.equal(pts[4].y, 0);
});

test('parseChemicalFormula handles nested parentheses correctly', () => {
  assert.deepEqual(parseChemicalFormula('Ca(OH)2'), { Ca: 1, O: 2, H: 2 });
  assert.deepEqual(parseChemicalFormula('Al2(SO4)3'), { Al: 2, S: 3, O: 12 });
});

test('balanceChemicalEquation balances classic textbook reactions', () => {
  const water = balanceChemicalEquation('H2 + O2 -> H2O');
  assert.equal(water.ok, true);
  assert.equal(water.balanced, '2H2 + O2 → 2H2O');

  const rust = balanceChemicalEquation('Fe + O2 -> Fe2O3');
  assert.equal(rust.ok, true);
  assert.equal(rust.balanced, '4Fe + 3O2 → 2Fe2O3');

  const combustion = balanceChemicalEquation('C3H8 + O2 -> CO2 + H2O');
  assert.equal(combustion.ok, true);
  assert.equal(combustion.balanced, 'C3H8 + 5O2 → 3CO2 + 4H2O');
});
