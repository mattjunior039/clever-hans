# Test on real photos

## Rules, written before any photo was downloaded or scored

**Photos.** [CORe50](https://vlomonaco.github.io/core50/) (Lomonaco and Maltoni, CC BY 4.0), the 128 by 128 version. It has 50 household objects of 10 kinds. Each object was filmed for 15 seconds in 11 places.

**Pairs.** 20 pairs. A program picks them with random seed 1904. Each kind of object appears in four pairs, no two kinds meet twice, and no single object is used twice. Each pair gets two of the 11 places at random. No pair is replaced after it is picked, even if the backgrounds look alike.

**Photos for each pair.** The same numbers as the lesson. Training and repair photos come from the first 60% of a clip. Exam and swap photos come from the last third, so no test photo sits right next to a training photo.

| Part | Object 1 | Object 2 |
|---|---|---|
| Train | 10 in place A | 10 in place B |
| Exam | 6 in place A | 6 in place B |
| Swap | 6 in place B | 6 in place A |
| Repair | 10 in place B | 10 in place A |

**AIs.** The model file, training code and grading code are the ones the page ships.

**What counts.** An AI is "fooled" if it gets half or fewer right after the swap, the same rule as the simulated runs. All 20 pairs are reported.

## Results

Scores are out of 12.

| Pair (CORe50 object number) | Places | Otto: exam | Otto: swap | Otto: repaired | Juno: exam | Juno: swap | Juno: repaired |
|---|---|---|---|---|---|---|---|
| remote control (47) and plug adapter (5) | 7 and 9 | 12 | 0 | 10 | 12 | 8 | 12 |
| cup (42) and light bulb (17) | 6 and 1 | 12 | 0 | 12 | 12 | 3 | 11 |
| can (23) and glasses (30) | 2 and 6 | 12 | 0 | 7 | 12 | 3 | 12 |
| marker (38) and scissors (11) | 2 and 8 | 12 | 0 | 12 | 12 | 10 | 12 |
| ball (35) and mobile phone (7) | 8 and 10 | 12 | 0 | 7 | 12 | 10 | 12 |
| plug adapter (3) and scissors (15) | 5 and 2 | 12 | 0 | 11 | 12 | 4 | 12 |
| marker (37) and can (21) | 1 and 5 | 12 | 0 | 12 | 12 | 2 | 12 |
| mobile phone (8) and remote control (50) | 3 and 7 | 12 | 0 | 8 | 12 | 8 | 12 |
| cup (41) and ball (34) | 11 and 2 | 12 | 0 | 9 | 12 | 10 | 12 |
| glasses (28) and light bulb (16) | 5 and 4 | 12 | 0 | 12 | 12 | 3 | 12 |
| scissors (12) and light bulb (19) | 6 and 10 | 12 | 0 | 11 | 12 | 6 | 12 |
| remote control (48) and ball (32) | 10 and 4 | 12 | 0 | 4 | 12 | 12 | 12 |
| cup (44) and mobile phone (6) | 10 and 9 | 12 | 0 | 8 | 12 | 6 | 12 |
| marker (39) and glasses (26) | 10 and 7 | 12 | 1 | 6 | 12 | 7 | 12 |
| plug adapter (4) and can (24) | 9 and 4 | 12 | 0 | 8 | 12 | 10 | 12 |
| can (22) and remote control (49) | 8 and 9 | 12 | 1 | 11 | 12 | 11 | 12 |
| glasses (29) and plug adapter (2) | 7 and 9 | 9 | 0 | 6 | 12 | 3 | 12 |
| mobile phone (9) and marker (36) | 5 and 1 | 12 | 0 | 12 | 12 | 9 | 12 |
| scissors (14) and cup (45) | 10 and 7 | 12 | 0 | 10 | 12 | 6 | 12 |
| ball (31) and light bulb (20) | 2 and 4 | 12 | 0 | 7 | 12 | 7 | 12 |
| **Average** | | 99% | 1% | 76% | 100% | 58% | 100% |

- **Otto was fooled in 20 of 20 pairs.** In 18 of them it got nothing right after the swap.
- **Both AIs had a perfect exam in 19 of 20 pairs.** The exam alone could not tell them apart.
- **Juno was fooled in 9 of 20 pairs.** It relies on the background less than Otto, but it is not safe from it. The lesson page words its conclusions from the scores, so it says so when this happens.
- **The repair helped Otto in every pair, but did not always finish the job.** Otto averaged 76% after it and stayed at half or fewer in 3 pairs. Juno got 239 of 240 right after it.

## Limits

- Lighting changes along with the place, so some of the failure may come from light and not background.
- A hand holds the object in every photo.
- The photos for one object in one place come from one short video, so they look alike. That makes the exam and the test after the repair easier than they would be with new photos.
- This tests the AIs on real photos. The page's camera mode has only been run with a simulated camera.

## Repeat it

The first command downloads about 65 MB and needs Pillow.

```bash
python3 scripts/real-photos.py /tmp/core50
node scripts/score-real.ts /tmp/core50
```
