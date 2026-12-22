# Evidence so far

## What was tested

Does an AI that scores 100% fail when the backgrounds are swapped, and does the repair used in the lesson fix it?

`scripts/photos.py` pasted cut-out objects onto six drawn backgrounds. There were 24 pairs of objects in each of four setups, so 96 runs. Each run trained on 10 photos per object and was scored on new photos. The training code and the image model are the ones the page ships.

## Results for the two AIs in the lesson

| Setup | Otto: exam | Otto: swap | Otto: swap after repair | Juno: exam | Juno: swap | Juno: swap after repair |
|---|---|---|---|---|---|---|
| Different objects, 30% of the photo | 100% | 2% | 100% | 100% | 99% | 100% |
| Look-alike objects, 30% | 100% | 1% | 100% | 100% | 84% | 100% |
| Look-alike objects, 10% | 100% | 0% | 98% | 100% | 54% | 100% |
| Different objects, 5% | 100% | 0% | 91% | 100% | 39% | 100% |

Otto got half or fewer right after the swap in 95 of 96 runs. Juno did in 31 of 96, all of them with small or look-alike objects. That is why the page tells students to fill the frame, and why it never assumes Juno will pass.

Otto is weaker on a background nobody trained on: 65 to 90% after the repair. The repair removes one shortcut. It does not make Otto good at everything.

All six depths of the network that were tried are in [evidence/scores.txt](evidence/scores.txt). In that file `exam` is the ordinary test, `empty` is how often the usual object was named on an empty background, `fixed` is the swap test after the repair, and `fixedNew` is a new background after the repair.

## How Otto's depth was chosen

The rule was written first: the lowest swap score that still gets 100% on the exam, at least 90% after the repair, and 10% or less on the swap. The rule did not say whether that meant every setup or the average. Stage 3 is the only depth that meets it in every setup. Stages 1 and 2 repair poorly on small objects, and stage 4 reaches 12% on one swap.

## Two mistakes this caught

- The first plan used one AI, the last layer. With clearly different objects it passes the swap, so there would have been nothing to discover.
- The first repair added 5 swapped photos per object to the 10 originals. The background still gave the answer away most of the time, and Otto scored as low as 5%. The lesson now adds 10 per object, so neither background is tied to one object.

## Not tested yet

- The page's camera mode with a real camera. Everything above is pasted photos on drawn backgrounds. A separate test on real photos is in [real-photos.md](real-photos.md).
- Whether students learn anything. The before and after questions are ready, and nobody has taken them.
- Slow school Chromebooks.

## Repeat it

```bash
python3 scripts/photos.py runs <recompute-lab>/data/swarmsort /tmp/diff30 diff .3
node scripts/score-runs.ts /tmp/diff30
```
