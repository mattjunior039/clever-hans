# Clever Hans: design

Approved Dec 21, 2026. Entry for ConstructEd 2026, due Dec 28, 9:45 PM Pacific.

## The idea

Two AIs take the same test. Both score 100%. Only one of them looked at the object. The student's job is to invent the test that tells them apart.

**Problem.** A perfect score can hide a wrong reason, in people and in AI. Students use AI for schoolwork, but few are shown how to check whether it learned the right thing.

**Who it is for.** Ages 10 to 14, alone or with a teacher and a projector. About 8 minutes.

**Why it is not another misconception quiz.** Most public rival entries examine the student. Here the student is the examiner.

## What the student does

1. **Meet Hans.** The horse that seemed to do arithmetic but was reading his questioner's body language.
2. **Train.** Photograph two objects, 10 photos each, each object on its own background. A built-in photo set does the same job with no camera.
3. **Exam day.** Both AIs get 100% on new photos of the same setup. The student says whether each AI understands, and how sure they are.
4. **Be the examiner.** Change one thing: swap the backgrounds, remove the object, or use a new background. Predict first, then see the result.
5. **Repair.** Photograph both objects on both backgrounds, retrain and run the same tests again.
6. **Use it elsewhere.** Two short questions, asked before and after. Example: "An AI finds sick plants with 99% accuracy. Every sick plant was photographed in the greenhouse. What would you test next?"

## What the experiment showed

I built test photos by pasting cut-out objects onto six backgrounds, then trained with Recompute's own code. There were 24 object pairs in each of four setups, 96 runs in total.

| Test | AI that sees colours and textures | AI that sees whole objects |
|---|---|---|
| Same backgrounds | 100% | 100% |
| Backgrounds swapped | 0 to 2% | 70 to 100% |
| Empty background: names the object usually there | 100% | 88 to 98% |
| Both objects on both backgrounds, after the repair | 90 to 100% | 100% |
| New background, after the repair | 69 to 89% | 100% |

Ranges are the averages of the four setups. The first AI scored 50% or less on the swap in all 96 runs.

**What changed because of this.** The original plan used only the second kind of AI, and that one mostly passes the swap. The two AIs side by side are the lesson. Both are the same network: the first reads its middle layer, the second its last layer. The app must say so openly.

**Not proven yet.** These were pasted photos, not camera photos, and the network was EfficientNet-B0, not the MobileNetV3 that Recompute uses. The first build step repeats the test with the real model and a real camera.

## Changed during the build

- The numbers above came from a stand-in network. The real model gives the same picture: see [evidence.md](evidence.md).
- The repair adds 20 photos, not 10. A smaller repair left the shortcut in place.
- With small objects Juno is fooled too, so the page asks students to fill the frame and words its conclusions from the measured scores.

## Approaches considered

- **Two AIs side by side (proposed).** Reliable in the experiment and the clearest story. Costs one extra model output.
- **One AI, swap the background.** Simpler, but with clearly different objects it usually passes, so the demo would fall flat.
- **A tiny AI trained from raw pixels.** Easy to fool, but it stays poor after the repair when objects are small, so students would not see their fix work.

## How it is built

- One static web page on GitHub Pages. No accounts, no server. Photos stay on the device.
- Reuse Recompute's training code and its image model, with a middle-layer output added.
- If the camera is blocked or missing, the built-in photo set runs the whole lesson.
- A "copy my results" button gives testers anonymous text to send back.

**Left out:** chat tutor, leaderboard, teacher dashboard, more than two objects, photos of people.

## How we will know it works

1. Rerun the 96 simulated runs with the model that ships.
2. Try at least 10 real object pairs with a real camera, and report every one, including failures.
3. Ask 5 to 10 testers the two questions before and after. Fix the questions and the scoring rule before the first tester starts. Report it as a small pilot, not proof.

**Stop rule.** If the first AI does not drop to 50% or less on at least 8 of 10 real pairs, use the built-in photos as the main lesson and say so.

## Credit

Breakable Machine (AAAI 2026) has students fool an image classifier. The write-up will cite it and say what is different: students compare two AIs with the same score, find the cause and repair the training photos. AI help will be disclosed.
