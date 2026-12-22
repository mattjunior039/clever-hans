import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NEED, examine, group, looksAt, missing, questionsRight, resultText, trainBoth, verdict, type Photo } from '../src/lesson.ts';

// "mid" sees only the background, "full" sees only the object.
let n = 0;
const shot = (obj: -1 | 0 | 1, bg: 0 | 1 | 2, use: Photo['use']): Photo => {
  const noise = () => 0.05 * Math.sin(++n);
  return { obj, bg, use, src: '', mid: Float32Array.from([+(bg === 0), +(bg === 1), +(bg === 2), noise()]), full: Float32Array.from([+(obj === 0), +(obj === 1), noise()]) };
};
const many = (k: number, ...a: Parameters<typeof shot>) => Array.from({ length: k }, () => shot(...a));
const train = [...many(10, 0, 0, 'train'), ...many(10, 1, 1, 'train')];
const swap = [...many(6, 0, 1, 'swap'), ...many(6, 1, 0, 'swap')];

test('both AIs pass the ordinary exam', () => {
  const r = examine(trainBoth(train), [...many(6, 0, 0, 'exam'), ...many(6, 1, 1, 'exam')]);
  assert.equal(r.mid.right, 12);
  assert.equal(r.full.right, 12);
});

test('swapping the backgrounds fools only the background reader', () => {
  const r = examine(trainBoth(train), swap);
  assert.deepEqual([r.mid.right, r.full.right, r.mid.total], [0, 12, 12]);
});

test('mixed photos repair it, more of the same do not', () => {
  const same = [...train, ...many(5, 0, 0, 'more'), ...many(5, 1, 1, 'more')];
  assert.equal(examine(trainBoth(same), swap).mid.right, 0);
  // Once the background no longer gives the answer away, a background reader can only guess.
  const mixed = [...train, ...many(10, 0, 1, 'repair'), ...many(10, 1, 0, 'repair')];
  assert.ok(examine(trainBoth(mixed), swap).mid.right > 0);
  assert.equal(examine(trainBoth(mixed), swap).full.right, 12);
});

test('empty photos count how often the usual object is named', () => {
  const r = examine(trainBoth(train), [...many(4, -1, 0, 'empty'), ...many(4, -1, 1, 'empty')]);
  assert.equal(r.mid.right, 8);
  assert.ok(r.mid.sure > 0.5 && r.mid.sure <= 1);
});

test('conclusions follow the score, including results nobody hoped for', () => {
  assert.equal(looksAt({ right: 0, total: 12 }), 'background');
  assert.equal(looksAt({ right: 12, total: 12 }), 'object');
  assert.equal(looksAt({ right: 6, total: 12 }), 'both');
  assert.equal(looksAt({ right: 0, total: 0 }), 'both');
  assert.notEqual(verdict('swap', 'Otto', { right: 0, total: 12 }), verdict('swap', 'Otto', { right: 12, total: 12 }));
  assert.match(verdict('swap', 'Otto', { right: 12, total: 12 }), /still/);
});

test('missing photos are named and extra ones are fine', () => {
  const have = [...many(10, 0, 0, 'train'), ...many(7, 1, 1, 'train')];
  assert.deepEqual(missing(have, 'train').map((m) => [m.obj, m.bg, m.need]), [[1, 1, 3]]);
  assert.deepEqual(missing([...have, ...many(9, 1, 1, 'train')], 'train'), []);
  assert.equal(group(have, 'train').length, 17);
  assert.ok(NEED.every((x) => x.n > 0));
});

test('question scoring and the result line hold no personal data', () => {
  assert.equal(questionsRight([2, 1]), 2);
  assert.equal(questionsRight([0, 1]), 1);
  assert.equal(questionsRight([]), 0);
  const t = resultText({ source: 'camera', before: [0, 1], after: [2, 1], scores: { exam: { mid: { right: 12, total: 12 }, full: { right: 12, total: 12 } } }, fix: 'repair' });
  assert.match(t, /before 1 of 2 \(A, B\)/);
  assert.match(t, /after 2 of 2 \(C, B\)/);
  assert.match(t, /exam: Otto 12\/12, Juno 12\/12/);
});
