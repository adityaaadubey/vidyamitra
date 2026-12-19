import assert from 'node:assert/strict';
import test from 'node:test';
import {
  WB_HEIGHT,
  WB_WIDTH,
  buildArcSvgPath,
  buildCircleRadiusScene,
  buildOhmsLawScene,
  buildPythagorasScene,
  detectSimulationTopic,
  estimateElementLength,
  getOfflineWhiteboardScene,
  sampleElementAtProgress,
  sanitizeWhiteboardScene,
} from './whiteboardEngine';

test('sampleElementAtProgress computes exact line and circle pencil positions', () => {
  const line = { type: 'line' as const, x1: 100, y1: 200, x2: 300, y2: 400 };
  assert.deepEqual(sampleElementAtProgress(line, 0), { x: 100, y: 200 });
  assert.deepEqual(sampleElementAtProgress(line, 0.5), { x: 200, y: 300 });
  assert.deepEqual(sampleElementAtProgress(line, 1), { x: 300, y: 400 });

  const circle = { type: 'circle' as const, cx: 250, cy: 240, r: 100 };
  const start = sampleElementAtProgress(circle, 0);
  const mid = sampleElementAtProgress(circle, 0.5);
  assert.ok(Math.abs(start.x - 350) < 1e-6 && Math.abs(start.y - 240) < 1e-6);
  assert.ok(Math.abs(mid.x - 150) < 1e-6 && Math.abs(mid.y - 240) < 1e-6);
  assert.ok(Math.abs(estimateElementLength(circle) - 200 * Math.PI) < 1e-4);
});

test('sanitizeWhiteboardScene clamps coordinates and rejects invalid elements', () => {
  const scene = sanitizeWhiteboardScene({
    title: 'Test Board',
    summary: 'Safe clamping check',
    subject: 'Mathematics',
    steps: [
      {
        title: 'Step 1',
        caption: 'Clamped circle',
        elements: [
          { type: 'circle', cx: 9999, cy: -50, r: 999, color: 'javascript:alert(1)', fill: 'url(#evil)' },
          { type: 'script', bad: true },
          { type: 'text', x: 100, y: 80, text: '   ' },
          { type: 'polygon', points: [{ x: 10, y: 10 }, { x: 20, y: 20 }] },
        ],
      },
      { title: 'Empty step', caption: 'Should drop', elements: [] },
    ],
  });

  assert.ok(scene);
  assert.equal(scene.steps.length, 1);
  assert.equal(scene.steps[0].elements.length, 1);
  const el = scene.steps[0].elements[0];
  assert.equal(el.type, 'circle');
  if (el.type === 'circle') {
    assert.ok(el.cx <= WB_WIDTH - 30);
    assert.ok(el.cy >= 30 && el.cy <= WB_HEIGHT - 30);
    assert.ok(el.r <= 220);
    assert.equal(el.color, 'ink');
    assert.equal(el.fill, 'none');
  }
});

test('detectSimulationTopic detects English, Hindi, and Marathi topics', () => {
  assert.equal(detectSimulationTopic('how to find circle radius?'), 'circle_radius');
  assert.equal(detectSimulationTopic('वृत्त की त्रिज्या कैसे निकालें'), 'circle_radius');
  assert.equal(detectSimulationTopic('वर्तुळाची त्रिज्या कशी काढायची'), 'circle_radius');
  assert.equal(detectSimulationTopic('Explain Pythagoras theorem'), 'pythagoras');
  assert.equal(detectSimulationTopic('ओम का नियम क्या है'), 'ohms_law');
  assert.equal(detectSimulationTopic('Show quadratic parabola vertex'), 'quadratic');
  assert.equal(detectSimulationTopic('Simple pendulum time period'), 'pendulum');
  assert.equal(detectSimulationTopic('Tell me about Akbar'), null);
});

test('buildCircleRadiusScene and buildPythagorasScene generate mathematically exact labels', () => {
  const circleScene = buildCircleRadiusScene(5, 'diameter', 'en');
  assert.equal(circleScene.simulationKind, 'circle_radius');
  assert.equal(circleScene.steps.length, 5);
  assert.ok(circleScene.steps[3].formula?.includes('10'));
  assert.ok(circleScene.steps[4].formula?.includes('10 / 2 = 5'));

  const pyth = buildPythagorasScene(3, 4);
  assert.equal(pyth.simulationKind, 'pythagoras');
  assert.ok(pyth.steps[2].formula?.includes('5'));
});

test('buildArcSvgPath produces valid SVG arc command', () => {
  const path = buildArcSvgPath(100, 100, 50, 0, 90);
  assert.ok(path.startsWith('M 150.00 100.00 A 50.00 50.00'));
});

test('getOfflineWhiteboardScene resolves ohms_law, quadratic, and pendulum scenes accurately', () => {
  const ohm = getOfflineWhiteboardScene('ohms_law', 'en');
  assert.equal(ohm.simulationKind, 'ohms_law');
  assert.equal(ohm.subject, 'Physics');

  const ohmPrompt = getOfflineWhiteboardScene('Explain Ohm law voltage 12V', 'hi');
  assert.equal(ohmPrompt.simulationKind, 'ohms_law');

  const quad = getOfflineWhiteboardScene('quadratic', 'en');
  assert.equal(quad.simulationKind, 'quadratic');

  const pend = getOfflineWhiteboardScene('pendulum', 'en');
  assert.equal(pend.simulationKind, 'pendulum');

  const directOhm = buildOhmsLawScene(12, 6, 'mr');
  assert.ok(directOhm.steps[2].formula?.includes('2'));
});
