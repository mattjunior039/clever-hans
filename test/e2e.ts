// Runs the built page in Chrome. Usage: npm run build && npm run e2e
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium, type Page } from 'playwright';

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  const f = path.join('dist', new URL(q.url!, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'content-length': fs.statSync(f).size });
  fs.createReadStream(f).pipe(r);
}).listen(0);
const base = process.env.SITE ?? `http://localhost:${(server.address() as { port: number }).port}/`;
const shots = process.env.SHOTS;
if (shots) fs.mkdirSync(shots, { recursive: true });

const click = (p: Page, name: string | RegExp) => p.getByRole('button', { name }).click({ timeout: 20000 });
const title = (p: Page, t: string | RegExp) => p.getByRole('heading', { level: 1, name: t }).waitFor({ timeout: 20000 });
const pick = (p: Page, text: string, n = 0) => p.getByLabel(text, { exact: true }).nth(n).check();

async function noOverflow(p: Page, where: string) {
  const [w, v] = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(w <= v, `${where} is ${w}px wide on a ${v}px screen`);
}
async function snap(p: Page, name: string) {
  await noOverflow(p, name);
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
}

async function questions(p: Page, picks: number[], tag: string) {
  for (const [i, k] of picks.entries()) {
    await title(p, `Question ${i + 1} of 2`);
    if (!i) await snap(p, `${tag}-question`);
    await p.getByRole('radio').nth(k).check();
    await click(p, i ? 'Continue' : 'Next question');
  }
}

async function take(p: Page) {
  const b = p.locator('.take');
  for (let i = 0; i < (await b.count()); i++) {
    if ((await b.nth(i).textContent()) === 'Done') continue;
    await b.nth(i).click({ timeout: 20000 });
    await p.waitForFunction((k) => document.querySelectorAll('.take')[k]?.textContent === 'Done', i, { timeout: 20000 });
  }
}

async function lesson(p: Page, tag: string, camera: boolean) {
  await p.goto(base);
  await p.waitForTimeout(2700);
  await snap(p, `${tag}-start`);
  await click(p, 'Start with two questions');
  await questions(p, [0, 2], tag);
  await title(p, 'What Hans was really doing');
  await snap(p, `${tag}-story`);
  await click(p, camera ? 'Use my camera' : 'Use the built-in photos');
  if (camera) { await title(p, 'Name your objects'); await snap(p, `${tag}-names`); await click(p, 'Set up the photos'); }
  await title(p, 'Train Otto and Juno');
  if (camera) {
    assert.ok(await p.getByRole('button', { name: 'Train both AIs' }).isDisabled(), 'training is locked without photos');
    await take(p);
    await p.locator('.thumb').first().click();
    await p.getByText('Still needed: 1 of mug on the table.').waitFor();
    assert.ok(await p.getByRole('button', { name: 'Train both AIs' }).isDisabled(), 'removing a photo locks training again');
    await take(p);
  }
  await snap(p, `${tag}-train`);
  await click(p, 'Train both AIs');
  await title(p, 'Exam day');
  if (camera) await take(p);
  await click(p, 'Give the exam');
  await title(p, /Two perfect scores|The exam results/);
  await pick(p, 'Both of them');
  await snap(p, `${tag}-exam`);
  await click(p, 'Become the examiner');
  await title(p, 'Change one thing');
  await snap(p, `${tag}-tests`);
  for (const t of camera ? ['Swap the backgrounds'] : ['Swap the backgrounds', 'Take the object away', 'Use a new background']) {
    await p.locator('.test', { hasText: t }).getByRole('button').click();
    await title(p, t);
    const words = t.startsWith('Take') ? 'Name the object that usually sits there' : 'Get most right';
    await pick(p, words, 0);
    await pick(p, words, 1);
    if (camera) await take(p);
    if (t.startsWith('Swap')) await snap(p, `${tag}-predict`);
    await click(p, 'Run the test');
    await p.locator('.board').waitFor({ timeout: 20000 });
    await snap(p, `${tag}-${t.split(' ')[0].toLowerCase()}`);
    await click(p, 'Back to the tests');
  }
  await click(p, /Decide what each AI learned|I have seen enough/);
  await pick(p, 'The background', 0);
  await pick(p, 'The object', 1);
  await snap(p, `${tag}-reveal`);
  await click(p, 'Repair Otto');
  if (!camera) {
    await pick(p, '20 more photos taken the same way as before');
    await click(p, 'Add them and train again');
    await title(p, 'The swap test again');
    await snap(p, `${tag}-more`);
    await click(p, 'Try the other 20 photos');
  }
  await pick(p, '20 photos with the backgrounds swapped');
  if (camera) await take(p);
  await click(p, 'Add them and train again');
  await title(p, 'The swap test again');
  await snap(p, `${tag}-repaired`);
  await click(p, 'Finish');
  await questions(p, [2, 1], `${tag}-after`);
  await title(p, 'The question behind the answer');
  await snap(p, `${tag}-finish`);
  return p.getByLabel('Your results').inputValue();
}

const real = await chromium.launch({ channel: 'chrome' });
const fake = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
type Check = [string, (p: Page) => Promise<void>, { width: number; height: number }?, boolean?];
const wide = { width: 1180, height: 820 };
const checks: Check[] = [
  ['full lesson on built-in photos', async (p) => {
    const text = await lesson(p, 'wide', false);
    console.log(text.replace(/^/gm, '    '));
    const n = (label: string) => text.match(new RegExp(`${label}: Otto (\\d+)/12, Juno (\\d+)/12`))!.slice(1).map(Number);
    assert.deepEqual(n('exam'), [12, 12]);
    assert.ok(n('swap')[0] <= 2 && n('swap')[1] >= 10, 'the swap separates them');
    assert.ok(n('swap after more of the same')[0] <= 3, 'more of the same does not repair Otto');
    assert.ok(n('swap after repair')[0] >= 10, 'swapped photos repair Otto');
    assert.match(text, /before 0 of 2 \(A, C\)/);
    assert.match(text, /after 2 of 2 \(C, B\)/);
  }],
  ['full lesson at 375 px', async (p) => void (await lesson(p, 'phone', false)), { width: 375, height: 740 }],
  ['full lesson with a camera', async (p) => assert.match(await lesson(p, 'camera', true), /photos: camera/), wide, true],
  ['camera refused falls back to built-in photos', async (p) => {
    await p.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
    await p.goto(base);
    await click(p, 'Start with two questions');
    await questions(p, [0, 0], 'refused');
    await click(p, 'Use my camera');
    await p.getByText('The camera is not available.').waitFor();
    await click(p, 'Use the built-in photos');
    await title(p, 'Train Otto and Juno');
  }],
  ['a failed model download can be retried', async (p) => {
    let block = true;
    await p.route('**/two-depths.onnx', (r) => (block ? r.abort() : r.continue()));
    await p.goto(base);
    await click(p, 'Start with two questions');
    await questions(p, [0, 0], 'retry');
    await click(p, 'Use the built-in photos');
    await p.getByText('The AI did not finish loading.').waitFor();
    block = false;
    await click(p, 'Try again');
    await title(p, 'Train Otto and Juno');
  }],
  ['keyboard alone reaches training', async (p) => {
    await p.goto(base);
    const press = async (name: string) => {
      for (let i = 0; i < 30; i++) {
        if (await p.evaluate((n) => document.activeElement?.tagName === 'BUTTON' && document.activeElement.textContent === n, name)) return p.keyboard.press('Enter');
        await p.keyboard.press('Tab');
      }
      throw new Error(`cannot reach "${name}" with Tab`);
    };
    await press('Start with two questions');
    for (const next of ['Next question', 'Continue']) { await p.keyboard.press('Tab'); await p.keyboard.press('Space'); await press(next); }
    await press('Use the built-in photos');
    await title(p, 'Train Otto and Juno');
  }],
];

const only = process.argv[2];
const results = await Promise.all(checks.filter(([n]) => !only || n.includes(only)).map(async ([name, run, viewport = wide, camera]) => {
  const page = await (await (camera ? fake : real).newContext({ viewport })).newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !name.includes('retried')) problems.push(`console: ${m.text()}`); });
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(base)) problems.push(`outside request: ${r.url()}`); });
  const t = Date.now();
  try { await run(page); assert.deepEqual(problems, []); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)`); return true; }
  catch (e) { console.log(`FAIL  ${name}: ${(e as Error).message.slice(0, 500)} ${problems.join(' | ')}`); if (shots) await page.screenshot({ path: `${shots}/FAIL-${name.slice(0, 12)}.png` }).catch(() => {}); return false; }
}));
await Promise.all([real.close(), fake.close()]);
server.close();
process.exit(results.every(Boolean) ? 0 : 1);
