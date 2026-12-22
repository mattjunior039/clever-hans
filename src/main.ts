import { NAMES, NEED, QUESTIONS, examine, group, looksAt, missing, questionsRight, resultText, trainBoth, verdict, type Brains, type Eye, type Photo, type Record_, type Result, type Use } from './lesson.ts';
import { loadVision, look, square } from './vision.ts';

type Child = Node | string | null | false;
type Props = Record<string, string | number | boolean | EventListener | null>;
function h(tag: string, props: Props = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') el.addEventListener(k, v);
    else if (v !== null && v !== false) el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...kids.filter((k): k is Node | string => !!k));
  return el;
}
const p = (...kids: Child[]) => h('p', {}, ...kids);
const button = (text: string, click: () => void, cls = '') => h('button', { type: 'button', class: cls, click }, text) as HTMLButtonElement;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const EYES: Eye[] = ['mid', 'full'];

const app = document.getElementById('app')!;
const photos: Photo[] = [];
const rec: Record_ = { source: 'built-in', before: [], after: [], scores: {} };
let objects = ['hedgehog', 'rooster'];
let places = ['wood', 'green check', 'blue cloth'];
let credit = '';
let shelf: { file: string; obj: Photo['obj']; bg: Photo['bg']; use: Use }[] = [];
let brains: Brains;
let stream: MediaStream | null = null;

const STEPS = ['Train', 'Exam', 'Examine', 'Repair', 'Finish'];
function screen(step: number, title: string, ...kids: Child[]) {
  const head = h('h1', { tabindex: -1 }, title);
  app.className = step < 0 ? 'poster' : 'work';
  app.replaceChildren(
    step < 0 ? '' : h('ol', { class: 'steps', 'aria-label': 'Lesson steps' }, ...STEPS.map((s, i) => h('li', { class: i < step ? 'done' : '', 'aria-current': i === step && 'step' }, s))),
    head,
    ...kids.filter((k): k is Node | string => !!k),
  );
  scrollTo(0, 0);
  head.focus({ preventScroll: true });
}

function shoe(state: 'hit' | 'miss' | '') {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 40 44');
  svg.setAttribute('class', `shoe ${state}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M7 42 4 41C1 30 1 3 20 3s19 27 16 38l-3 1-5-2c4-10 4-27-8-27s-12 17-8 27z');
  svg.append(path);
  return svg;
}

const thing = (o: number) => (o < 0 ? 'nothing' : objects[o]);
const caption = (x: Pick<Photo, 'obj' | 'bg'>) => `${thing(x.obj)} on ${places[x.bg]}`;

/** One question at a time; the next button stays locked until something is picked. */
function choice(name: string, legend: string, options: string[], pick: (i: number) => void) {
  return h('fieldset', {}, h('legend', {}, legend), ...options.map((o, i) =>
    h('label', {}, h('input', { type: 'radio', name, value: i, change: () => pick(i) }), h('span', {}, o))));
}

// ---------- photos

const loaded = new Set<Use>();
async function fromShelf(use: Use, tick: (done: number, of: number) => void) {
  if (loaded.has(use)) return;
  const todo = shelf.filter((s) => s.use === use);
  const fresh: Photo[] = [];
  for (const s of todo) {
    const img = new Image();
    img.src = `photos/${s.file}`;
    await img.decode();
    fresh.push({ ...s, src: img.src, ...(await look(square(img))) });
    tick(fresh.length, todo.length);
    await wait(0);
  }
  photos.push(...fresh);
  loaded.add(use);
}

/** Live camera with one burst button per kind of photo still needed. */
function cameraFor(use: Use, onChange: () => void) {
  const video = h('video', { playsinline: true, autoplay: true, 'aria-label': 'Camera preview' }) as HTMLVideoElement;
  video.muted = true;
  video.srcObject = stream;
  const rows = NEED.filter((n) => n.use === use).map((n) => {
    const strip = h('div', { class: 'strip' });
    const count = h('span', { class: 'count' });
    const mine = () => photos.filter((x) => x.use === use && x.obj === n.obj && x.bg === n.bg);
    const go = button('', async () => {
      app.querySelectorAll<HTMLButtonElement>('.take').forEach((b) => (b.disabled = true));
      try {
        for (let left = n.n - mine().length; left > 0; left--) {
          const c = square(video);
          photos.push({ obj: n.obj, bg: n.bg, use, src: c.toDataURL('image/jpeg', 0.8), ...(await look(c)) });
          draw();
          await wait(350);
        }
      } finally {
        redraw.forEach((f) => f());
      }
    }, 'take');
    const draw = () => {
      const have = mine();
      count.textContent = `${have.length} of ${n.n}`;
      const left = n.n - have.length;
      go.textContent = left > 0 ? `Take ${left} photo${left > 1 ? 's' : ''}` : 'Done';
      go.disabled = left <= 0;
      strip.replaceChildren(...have.map((x, i) => h('button', { type: 'button', class: 'thumb', 'aria-label': `Remove photo ${i + 1} of ${caption(n)}`, click: () => { photos.splice(photos.indexOf(x), 1); draw(); } }, h('img', { src: x.src, alt: '' }))));
      onChange();
    };
    redraw.push(draw);
    return { el: h('div', { class: 'take-row' }, h('strong', {}, caption(n)), count, go, strip), draw };
  });
  rows.forEach((r) => r.draw());
  return h('div', { class: 'camera' }, video, h('div', {}, ...rows.map((r) => r.el), h('p', { class: 'hint' }, 'Fill the frame with the object and move it a little between photos. Tap a photo to remove it.')));
}
const redraw: (() => void)[] = [];

/** Get the photos for one part, then call `then`. The camera asks for them; the built-in set loads them. */
function gather(use: Use, label: string, then: () => void): HTMLElement {
  const note = h('p', { class: 'hint', role: 'status' });
  const go = button(label, async () => {
    go.disabled = true;
    try {
      if (rec.source === 'built-in') await fromShelf(use, (a, b) => (note.textContent = `Looking at photo ${a} of ${b}`));
      then();
    } catch (e) {
      console.error(e);
      note.textContent = 'A photo did not load. Check your connection and try again.';
      go.disabled = false;
    }
  }, 'main');
  if (rec.source === 'built-in') return h('div', { class: 'gather' }, go, note);
  redraw.length = 0;
  const cam = cameraFor(use, () => {
    const m = missing(photos, use);
    go.disabled = m.length > 0;
    note.textContent = m.length ? `Still needed: ${m.map((x) => `${x.need} of ${caption(x)}`).join(', ')}.` : 'All photos are ready.';
  });
  return h('div', { class: 'gather' }, cam, go, note);
}

// ---------- results

function board(use: Use, r: Record<Eye, Result>, before?: Record<Eye, { right: number; total: number }>) {
  const list = group(photos, use);
  return h('div', { class: 'board' },
    ...EYES.map((eye) => h('div', { class: `row ${eye}` },
      h('h3', {}, NAMES[eye]),
      h('div', { class: 'taps' }, ...list.map((x, i) => shoe(r[eye].says[i] === (x.obj < 0 ? x.bg : x.obj) ? 'hit' : 'miss'))),
      h('p', { class: 'score' }, h('strong', {}, `${r[eye].right} of ${r[eye].total}`), use === 'empty' ? ' named the usual object' : ' right', before ? `, was ${before[eye].right}` : ''),
    )),
    h('details', { open: use !== 'exam' }, h('summary', {}, 'See what each AI said about every photo'),
      h('ul', { class: 'answers' }, ...list.map((x, i) => h('li', {}, h('img', { src: x.src, alt: caption(x) }),
        ...EYES.map((eye) => h('span', { class: eye }, `${NAMES[eye]}: ${thing(r[eye].says[i])}`)))))));
}

function test(use: Use) {
  const r = examine(brains, group(photos, use));
  return { r, keep: { mid: { right: r.mid.right, total: r.mid.total }, full: { right: r.full.right, total: r.full.total } } };
}

// ---------- screens

function start() {
  const sum = h('p', { class: 'sum', 'aria-label': '3 plus 2. Hans taps five times.' }, h('span', { 'aria-hidden': 'true' }, '3 + 2'), h('span', { class: 'taps' }, ...[1, 2, 3, 4, 5].map(() => shoe('hit'))));
  screen(-1, 'The horse who could add', sum,
    p('Berlin, 1904. People ask a horse named Hans to add, and he taps the answer with his hoof. He is usually right.'),
    p('In the next 10 minutes you will train two AIs with even better scores. Your job is to find out whether they understand anything.'),
    button('Start with two questions', () => { void loadVision().catch(() => {}); questions('before', 0, story); }, 'main'));
}

function questions(when: 'before' | 'after', i: number, then: () => void) {
  if (i === QUESTIONS.length) return then();
  const next = button(i + 1 < QUESTIONS.length ? 'Next question' : 'Continue', () => questions(when, i + 1, then), 'main');
  next.disabled = true;
  screen(when === 'before' ? 0 : 4, `Question ${i + 1} of ${QUESTIONS.length}`,
    choice('q', QUESTIONS[i].text, QUESTIONS[i].options, (k) => { rec[when][i] = k; next.disabled = false; }),
    when === 'before' ? h('p', { class: 'hint' }, 'There is no grade. You will see these again at the end.') : null, next);
}

function story() {
  screen(0, 'What Hans was really doing',
    p('A scientist changed one thing: he had someone ask a sum without knowing the answer. Hans got lost.'),
    p('Hans had been watching people. They leaned in as he tapped and relaxed when he reached the right number, so he stopped. He had the right answers for the wrong reason.'),
    p('Now meet two AIs, Otto and Juno. You will teach both from the same photos.'),
    h('div', { class: 'pick' },
      button('Use the built-in photos', () => void useShelf(), 'main'),
      button('Use my camera', () => void useCamera(), 'other')),
    h('p', { class: 'hint', role: 'status', id: 'note' }, 'For the camera you need two objects and three backgrounds, such as a table, a towel and a sheet of paper. Keep people out of the photos.'));
}
const say = (t: string) => { const n = document.getElementById('note'); if (n) n.textContent = t; };

async function useShelf() {
  rec.source = 'built-in';
  try {
    const r = await fetch('photos/manifest.json');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const m = await r.json();
    [objects, places, credit, shelf] = [m.objects, m.backgrounds, m.credit, m.photos];
    await ready(train);
  } catch (e) {
    console.error(e);
    say('The photos did not load. Check your connection and choose again.');
  }
}

async function useCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch {
    return say('The camera is not available. Allow it in your browser, or use the built-in photos. The lesson is the same.');
  }
  rec.source = 'camera';
  const fields = ['First object', 'Second object', 'First background', 'Second background', 'Third background, for later'];
  const hints = ['mug', 'stapler', 'the table', 'a towel', 'paper'];
  const inputs = fields.map((_, i) => h('input', { type: 'text', maxlength: 24, required: true, value: hints[i] }) as HTMLInputElement);
  screen(0, 'Name your objects', p('Pick two objects that look clearly different. Each gets its own background.'),
    h('form', { submit: (e) => {
      e.preventDefault();
      const v = inputs.map((x) => x.value.trim());
      if (v.some((x) => !x)) return inputs[v.findIndex((x) => !x)].focus();
      objects = v.slice(0, 2); places = v.slice(2);
      void ready(train);
    } }, ...fields.map((f, i) => h('label', { class: 'field' }, f, inputs[i])), h('button', { class: 'main' }, 'Set up the photos')));
}

/** Wait for the model, with progress and a way to try again. */
async function ready(then: () => void) {
  const bar = h('progress', { max: 1, value: 0, 'aria-label': 'Loading the AI' }) as HTMLProgressElement;
  const note = h('p', { role: 'status' }, 'Loading the AI onto this device. This happens once and can take a minute.');
  screen(0, 'Waking up Otto and Juno', bar, note);
  bar.removeAttribute('value');
  try {
    await loadVision((s) => (bar.value = s));
    then();
  } catch (e) {
    console.error(e);
    bar.remove();
    note.textContent = 'The AI did not finish loading. Check your connection.';
    note.after(button('Try again', () => void ready(then), 'main'));
  }
}

function samples(use: Use) {
  if (rec.source !== 'built-in') return null;
  return h('div', { class: 'samples' }, ...NEED.filter((n) => n.use === use).map((n) =>
    h('figure', {}, h('div', { class: 'strip' }, ...shelf.filter((s) => s.use === use && s.obj === n.obj && s.bg === n.bg).map((s) => h('img', { src: `photos/${s.file}`, alt: '' }))),
      h('figcaption', {}, `${n.n} photos of ${caption(n)}`))));
}

function train() {
  screen(0, 'Train Otto and Juno', p(`Both AIs learn from the same 20 photos: the ${objects[0]} on ${places[0]}, and the ${objects[1]} on ${places[1]}.`), samples('train'),
    gather('train', 'Train both AIs', () => { brains = trainBoth(group(photos, 'train')); exam(); }),
    credit && rec.source === 'built-in' ? h('p', { class: 'hint' }, credit) : null);
}

function exam() {
  screen(1, 'Exam day', p('Here are 12 new photos, taken the same way as before. Neither AI has seen them.'), samples('exam'),
    gather('exam', 'Give the exam', () => {
      const { r, keep } = test('exam');
      rec.scores.exam = keep;
      const next = button('Become the examiner', () => examiner(), 'main');
      next.disabled = true;
      const same = r.mid.right === r.mid.total && r.full.right === r.full.total;
      screen(1, same ? 'Two perfect scores' : 'The exam results', board('exam', r),
        choice('who', `Who knows what a ${objects[0]} and a ${objects[1]} look like?`, ['Both of them', 'Only Otto', 'Only Juno', 'Neither of them', 'This exam cannot tell me'], () => (next.disabled = false)),
        h('p', { class: 'hint' }, 'Go with your best guess. You are about to find out.'), next);
    }));
}

const TESTS: { use: Use; name: string; what: () => string }[] = [
  { use: 'swap', name: 'Swap the backgrounds', what: () => `Put the ${objects[0]} on ${places[1]} and the ${objects[1]} on ${places[0]}.` },
  { use: 'empty', name: 'Take the object away', what: () => 'Show only the empty backgrounds. The AIs can only answer with one of the two objects.' },
  { use: 'new', name: 'Use a new background', what: () => `Put both objects on ${places[2]}, which neither AI has seen.` },
];

function examiner() {
  const left = TESTS.filter((t) => !rec.scores[t.use]);
  screen(2, 'Change one thing', p('A good examiner changes one thing and keeps the rest the same. Pick a test.'),
    h('div', { class: 'tests' }, ...TESTS.map((t) => {
      const s = rec.scores[t.use];
      return h('div', { class: s ? 'test done' : 'test' }, h('h2', {}, t.name), p(t.what()),
        s ? h('p', { class: 'score' }, `Otto ${s.mid.right} of ${s.mid.total}, Juno ${s.full.right} of ${s.full.total}`) : button('Try this test', () => predictTest(t), 'other'));
    })),
    rec.scores.swap ? button(left.length ? 'I have seen enough' : 'Decide what each AI learned', reveal, 'main') : h('p', { class: 'hint' }, 'Run the background swap at least once before you decide.'));
}

function predictTest(t: (typeof TESTS)[number]) {
  const guess: Partial<Record<Eye, number>> = {};
  const words = t.use === 'empty' ? ['Name the object that usually sits there', 'Name either one at random'] : ['Get most right', 'Get about half right', 'Get most wrong'];
  const room = h('div', {});
  const open = () => {
    if (EYES.some((e) => guess[e] === undefined) || room.childElementCount) return;
    room.append(gather(t.use, 'Run the test', () => outcome(t, guess as Record<Eye, number>, words)));
  };
  screen(2, t.name, p(t.what(), ' What do you think will happen?'), samples(t.use),
    h('div', { class: 'two' }, ...EYES.map((e) => choice(e, `${NAMES[e]} will`, words, (i) => { guess[e] = i; open(); }))), room);
}

function outcome(t: (typeof TESTS)[number], guess: Record<Eye, number>, words: string[]) {
  const { r, keep } = test(t.use);
  rec.scores[t.use] = keep;
  screen(2, t.name, board(t.use, r),
    ...EYES.map((e) => p(h('strong', {}, `You said ${NAMES[e]} would ${words[guess[e]].toLowerCase()}. `), verdict(t.use, NAMES[e], r[e]),
      t.use === 'empty' ? ` On average it was ${Math.round(r[e].sure * 100)}% sure.` : '')),
    button('Back to the tests', examiner, 'main'));
}

function reveal() {
  const s = rec.scores.swap!;
  const [otto, juno] = [looksAt(s.mid), looksAt(s.full)];
  const learned = { object: 'the object', background: 'the background', both: 'a mix of the object and the background' };
  const next = button('Repair Otto', repair, 'main');
  const answer = h('div', { role: 'status' });
  next.hidden = true;
  const picks: Partial<Record<Eye, number>> = {};
  const opts = ['The object', 'The background', 'A mix of both'];
  const show = () => {
    if (EYES.some((e) => picks[e] === undefined)) return;
    next.hidden = false;
    answer.replaceChildren(
      p(h('strong', {}, `The swap says Otto mostly used ${learned[otto]}, and Juno mostly used ${learned[juno]}.`)),
      p('Otto and Juno are the same network. Otto answers from the middle of it, where it notices colors and textures. Juno answers from the end, where it notices whole objects.'),
      otto === 'background' && juno === 'object' ? p('Both scored the same on the exam. Only the swap showed the difference.')
        : otto === 'object' ? p('Otto was not fooled this time. That is a real result. For a harder test, use smaller objects or backgrounds with stronger colors.')
        : juno !== 'object' ? p('Juno was pulled by the background too. That happens when the object is small in the photo or the two objects look alike.') : '');
  };
  screen(2, 'What did each one learn?', h('div', { class: 'two' }, ...EYES.map((e) => choice(e, `${NAMES[e]} was mostly using`, opts, (i) => { picks[e] = i; show(); }))), answer, next);
}

function repair() {
  const room = h('div', {});
  const options: { use: Use; text: string }[] = [
    { use: 'more', text: '20 more photos taken the same way as before' },
    { use: 'repair', text: '20 photos with the backgrounds swapped' },
  ];
  screen(3, 'Repair Otto', p('You can add 20 photos to the lesson and train again. Which 20 would help most?'),
    choice('fix', 'Add', options.map((o) => o.text), (i) => room.replaceChildren(gather(options[i].use, 'Add them and train again', () => retrain(options[i].use)))), room);
}

function retrain(use: Use) {
  rec.fix ??= use === 'repair' ? 'swapped backgrounds' : 'more of the same';
  brains = trainBoth([...group(photos, 'train'), ...group(photos, use)]);
  const { r, keep } = test('swap');
  const was = rec.scores.swap!;
  rec.scores[use === 'repair' ? 'swap after repair' : 'swap after more of the same'] = keep;
  const better = r.mid.right > was.mid.right;
  const text = use === 'more'
    ? better ? 'Otto improved a little. Every training photo still ties each object to its background, so the shortcut is still there.' : 'More of the same did not help. Every photo still ties each object to its background, so Otto had no reason to look elsewhere.'
    : better ? 'The background no longer gives the answer away, so Otto had to use something else.' : 'Otto did not improve on this swap. Look at the photos it missed: the object may be too small, or the two may share colors.';
  screen(3, 'The swap test again', board('swap', r, was), p(text),
    h('div', { class: 'pick' }, use === 'more' ? button('Try the other 20 photos', repair, 'main') : null, button(use === 'more' ? 'Finish anyway' : 'Finish', () => { stream?.getTracks().forEach((t) => t.stop()); questions('after', 0, finish); }, use === 'more' ? 'other' : 'main')));
}

function finish() {
  const text = resultText(rec);
  const box = h('textarea', { readonly: true, rows: text.split('\n').length, 'aria-label': 'Your results' }) as HTMLTextAreaElement;
  box.value = text;
  const copy = button('Copy my results', async () => {
    try { await navigator.clipboard.writeText(text); } catch { box.select(); copy.textContent = 'Press copy on your keyboard'; return; }
    copy.textContent = 'Copied';
  }, 'other');
  screen(4, 'The question behind the answer',
    p(`You picked the most useful test in ${questionsRight(rec.before)} of 2 questions before the lesson, and ${questionsRight(rec.after)} of 2 after.`),
    ...QUESTIONS.map((q, i) => h('div', { class: 'why' }, p(q.text), p(h('strong', {}, `${rec.after[i] === q.answer ? 'You chose' : 'Best choice'}: ${q.options[q.answer]}. `), q.why))),
    p('When a score looks perfect, ask what else could have given that answer. Then change that one thing.'),
    h('h2', {}, 'Your results'), p('This text has no name in it. If someone asked you to try the lesson, send it to them.'), box,
    h('div', { class: 'pick' }, copy, button('Start over', () => location.reload(), 'other')));
}

start();
