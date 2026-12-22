// The lesson's rules, with no page or camera code: train, test, conclude.
import { argmax, predict, trainHead, zeroHead } from './head.ts';

export type Use = 'train' | 'exam' | 'swap' | 'empty' | 'new' | 'more' | 'repair';
export interface Photo {
  obj: -1 | 0 | 1; // -1: nothing there
  bg: 0 | 1 | 2;
  use: Use;
  src: string;
  mid: Float32Array; // what Otto gets: the network's middle layer
  full: Float32Array; // what Juno gets: its last layer
}
export type Eye = 'mid' | 'full';
export const NAMES: Record<Eye, string> = { mid: 'Otto', full: 'Juno' };

/** How many photos each part of the lesson uses. */
export const NEED: { use: Use; obj: -1 | 0 | 1; bg: 0 | 1 | 2; n: number }[] = [
  { use: 'train', obj: 0, bg: 0, n: 10 }, { use: 'train', obj: 1, bg: 1, n: 10 },
  { use: 'exam', obj: 0, bg: 0, n: 6 }, { use: 'exam', obj: 1, bg: 1, n: 6 },
  { use: 'swap', obj: 0, bg: 1, n: 6 }, { use: 'swap', obj: 1, bg: 0, n: 6 },
  { use: 'empty', obj: -1, bg: 0, n: 4 }, { use: 'empty', obj: -1, bg: 1, n: 4 },
  { use: 'new', obj: 0, bg: 2, n: 6 }, { use: 'new', obj: 1, bg: 2, n: 6 },
  { use: 'more', obj: 0, bg: 0, n: 10 }, { use: 'more', obj: 1, bg: 1, n: 10 },
  { use: 'repair', obj: 0, bg: 1, n: 10 }, { use: 'repair', obj: 1, bg: 0, n: 10 },
];

type Shot = Pick<Photo, 'obj' | 'bg' | 'use'>;
export const group = <T extends Shot>(photos: T[], use: Use) => photos.filter((p) => p.use === use);

/** What still has to be photographed for one part of the lesson. */
export function missing(photos: Shot[], use: Use) {
  return NEED.filter((x) => x.use === use)
    .map((x) => ({ obj: x.obj, bg: x.bg, need: x.n - group(photos, use).filter((p) => p.obj === x.obj && p.bg === x.bg).length }))
    .filter((x) => x.need > 0);
}

export type Brains = Record<Eye, Float32Array>;
const dims = (x: Float32Array) => ({ inDim: x.length, classes: 2 });

export function trainBoth(photos: Photo[]): Brains {
  const fit = (eye: Eye) => {
    const d = dims(photos[0][eye]);
    return trainHead(zeroHead(d), d, photos.map((p) => p[eye]), photos.map((p) => p.obj));
  };
  return { mid: fit('mid'), full: fit('full') };
}

export interface Score { right: number; total: number }
export interface Result extends Score { says: number[]; sure: number }

/** Grade both AIs. On an empty photo, "right" counts naming the object usually seen there. */
export function examine(brains: Brains, photos: Photo[]): Record<Eye, Result> {
  const grade = (eye: Eye): Result => {
    const p = photos.map((x) => predict(brains[eye], dims(x[eye]), x[eye]));
    const says = p.map((x) => argmax(x));
    return {
      says,
      right: photos.filter((x, i) => says[i] === (x.obj < 0 ? x.bg : x.obj)).length,
      total: photos.length,
      sure: p.reduce((s, x) => s + Math.max(...x), 0) / (p.length || 1),
    };
  };
  return { mid: grade('mid'), full: grade('full') };
}

/** What a swap score says an AI relied on. */
export function looksAt({ right, total }: Score): 'object' | 'background' | 'both' {
  if (!total) return 'both';
  return right / total >= 0.8 ? 'object' : right / total <= 0.2 ? 'background' : 'both';
}

export function verdict(use: Use, name: string, s: Score): string {
  const share = s.total ? s.right / s.total : 0;
  if (use === 'empty') {
    return share >= 0.8
      ? `Nothing was there, and ${name} still named the object that usually sits on that background.`
      : `With nothing there, ${name} did not simply name the object that usually sits on that background.`;
  }
  if (use === 'swap') {
    return {
      object: `${name} still got most of them right. The background did not decide its answer.`,
      background: `${name} got most of them wrong. It answered with the object that used to be on that background.`,
      both: `${name} got some right and some wrong. The object and the background both pulled on its answer.`,
    }[looksAt(s)];
  }
  if (share >= 0.8) return `${name} got most of them right.`;
  return share <= 0.2 ? `${name} got most of them wrong.` : `${name} got some right and some wrong.`;
}

/** Asked before and after. The right option was fixed before anyone took the lesson. */
export const QUESTIONS = [
  {
    text: 'An AI sorts photos of sick plants and healthy plants. It gets 99% right. Every sick plant was photographed in a greenhouse, and every healthy plant was photographed outside. What should you do next?',
    options: ['Start using it, because 99% is very good', 'Take more photos in the same two places', 'Test it on sick plants outside and healthy plants in the greenhouse', 'Ask it how sure it is'],
    answer: 2,
    why: 'The AI could be spotting the greenhouse. Swapping the places is the test that shows whether it can spot a sick plant.',
  },
  {
    text: 'Sam gets 10 out of 10 on a multiplication quiz. The quiz always has the same ten questions in the same order. What would tell you most about whether Sam can multiply?',
    options: ['The score of 10 out of 10', 'Sam answering ten multiplication questions that are new', 'Sam taking the same quiz again next week', 'Sam saying the quiz felt easy'],
    answer: 1,
    why: 'Sam could have memorized ten answers. New questions change the one thing Sam might be relying on.',
  },
];

export const questionsRight = (picks: number[]) => QUESTIONS.filter((q, i) => picks[i] === q.answer).length;

export interface Record_ {
  source: 'built-in' | 'camera';
  before: number[];
  after: number[];
  scores: Partial<Record<string, Record<Eye, Score>>>;
  fix?: string;
}

/** The anonymous line a tester can send back. */
export function resultText(r: Record_): string {
  const quiz = (p: number[]) => `${questionsRight(p)} of ${QUESTIONS.length} (${p.map((i) => 'ABCD'[i]).join(', ')})`;
  const scores = Object.entries(r.scores).map(([k, s]) => `${k}: Otto ${s!.mid.right}/${s!.mid.total}, Juno ${s!.full.right}/${s!.full.total}`);
  return ['Clever Hans results', `photos: ${r.source}`, `before ${quiz(r.before)}`, `after ${quiz(r.after)}`, ...scores, ...(r.fix ? [`first fix tried: ${r.fix}`] : [])].join('\n');
}
