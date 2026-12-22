# Clever Hans

**Two AIs take the same test. Both score 100%. Only one of them looked at the object.**

**[Try it](https://mattjunior039.github.io/clever-hans/)**

Clever Hans is a 10-minute lesson for ages 10 to 14. Students train two AIs on the same photos, watch both get a perfect score, and then invent the test that tells them apart. It runs in a web page with no account, and photos never leave the device.

It is named after a horse in Berlin who seemed to do arithmetic in 1904. He was reading the faces and posture of the people asking.

## The problem

A perfect score can hide a wrong reason, in people and in AI. Most tools for this examine the student. Here the student is the examiner.

## What students do

1. Train two AIs, Otto and Juno, on two objects, each photographed on its own background.
2. Give both an exam. Both usually get every photo right.
3. Change one thing: swap the backgrounds, take the object away, or use a new background. They predict first.
4. Work out what each AI was using.
5. Choose 20 photos to repair Otto, and test again. More of the same does not help.
6. Answer two questions about new situations, asked before and after.

Students can use built-in photos or their own camera.

## Results so far

With the built-in photos, both AIs get 12 of 12 on the exam. After the background swap Otto gets 0 of 12 and Juno gets 12 of 12. After the right repair Otto gets 12 of 12.

Across 96 simulated runs, Otto got half or fewer right after the swap in 95. The numbers, the failures and what has not been tested are in [docs/evidence.md](docs/evidence.md).

On 20 randomly picked pairs of real objects, both AIs had a perfect exam in 19. After the swap Otto got half or fewer right in all 20, and Juno did in 9. Every pair is in [docs/real-photos.md](docs/real-photos.md).

**Not tested yet:** the camera mode with a real camera, slow Chromebooks, and whether students learn from it.

## How it works

Otto and Juno are the same network, MobileNetV3. Otto answers from a middle layer and Juno from the last one. A small classifier is trained on each, on the device, in the time it takes to press the button. The page says this openly at the end of the examiner step.

## Run it

You need Node.js 22.18 or newer.

```bash
npm install
```

```bash
npm run model && npm run build
```

Then serve the `dist` folder with any static web server. `npm test` checks the lesson rules, and `npm run e2e` runs the whole lesson in Chrome.

The first visit downloads about 25 MB.

## Related work

[Breakable Machine](https://arxiv.org/abs/2508.14201) (AAAI 2026) is a classroom game where students try to fool an image classifier. In Clever Hans, students compare two AIs with the same score, find the cause, and repair the training photos.

## Credits

- Training code and model choice from [Recompute Lab](https://github.com/mattjunior039/recompute-lab) (MIT).
- Built-in objects cut from Caltech 101 (Li, Andreeto, Ranzato, Perona, 2022), CC BY 4.0, pasted onto drawn backgrounds.
- MobileNetV3-Large (`mobilenetv3_large_100.ra_in1k`), Apache-2.0, with two extra outputs added and the weights unchanged.
- ONNX Runtime Web, MIT. Bowlby One and Atkinson Hyperlegible fonts, SIL Open Font License.
- Full texts: [credits.txt](public/credits.txt).

**AI use:** Claude (Anthropic) helped with research, design, code, tests and writing. No AI service is called when the page runs.

MIT license.
