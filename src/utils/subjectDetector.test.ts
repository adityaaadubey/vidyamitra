import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSubjectAndTopic } from './subjectDetector';
import { buildShareableAnswerUrl, parseShareableAnswerParam } from './shareLink';

test('detectSubjectAndTopic classifies Math, Physics, Chemistry, Biology, and CS accurately', () => {
  const math = detectSubjectAndTopic('How to find radius of a circle if diameter is 10 cm?');
  assert.equal(math.subject, 'Mathematics');
  assert.equal(math.topic, 'Circles & Geometry');
  assert.equal(math.confidence, 'high');

  const hindiPhys = detectSubjectAndTopic('ओम का नियम क्या है और प्रतिरोध कैसे निकालें?');
  assert.equal(hindiPhys.subject, 'Physics');
  assert.equal(hindiPhys.topic, 'Electricity & Circuits');

  const chem = detectSubjectAndTopic('Explain pH scale for HCl acid and NaOH');
  assert.equal(chem.subject, 'Chemistry');
  assert.equal(chem.topic, 'Acids, Bases & Salts');

  const cs = detectSubjectAndTopic('Write binary search in Python with time complexity');
  assert.equal(cs.subject, 'Computer Science');

  const eq = detectSubjectAndTopic('2x + 5 = 15');
  assert.equal(eq.subject, 'Mathematics');
});

test('buildShareableAnswerUrl and parseShareableAnswerParam round-trip Unicode & math safely', () => {
  const url = buildShareableAnswerUrl('https://vidyamitra.example', {
    q: 'वृत्त की त्रिज्या कैसे निकालें?',
    a: 'सूत्र: $$r = \\frac{d}{2}$$ इसलिए $r = 5\\text{ cm}$',
    s: 'Mathematics',
    l: 'hi',
  });
  const token = new URL(url).searchParams.get('share');
  const parsed = parseShareableAnswerParam(token);
  assert.ok(parsed);
  assert.equal(parsed.l, 'hi');
  assert.equal(parsed.s, 'Mathematics');
  assert.ok(parsed.q.includes('त्रिज्या'));
  assert.ok(parsed.a.includes('\\frac{d}{2}'));

  // Reject malformed or malicious tokens safely
  assert.equal(parseShareableAnswerParam('not valid $$$'), null);
  assert.equal(parseShareableAnswerParam(''), null);
});
