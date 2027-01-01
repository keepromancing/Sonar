# Pocket sonar: reference

How it works, why it's built this way, and what was measured. For rules and commands see [AGENTS.md](../AGENTS.md), for what's open see [backlog.md](backlog.md).

## How it works

The mic hears every chirp more than once: first straight across the phone, then again off everything that reflects it. Sound covers about a foot per millisecond, there and back, so each millisecond between the two is a bit under 7 inches of distance.

For every ping, `app/engine.js` does this:

1. **Cut.** `Framer` takes one period out of the endless stream.
2. **Undo the chirp.** The chirp is long, so that it carries enough sound to hear. Dividing by its spectrum turns every copy of it into a short spike.
3. **Find the direct path.** It's the loudest spike by far. Its moment becomes zero and its loudness becomes one, so neither the phone's audio delay nor its volume matters from here on.
4. **Clean up.** In Measure, take out the phone's own ring once it's known. In Motion, take out the still room.
5. **Make up for distance.** An echo fades with the length of its trip, so each is scaled back up by that.
6. **Pick echoes.** A bump counts when it stands clear of the clutter around it and of the noise. Small bumps next to a strong one are its skirts, and don't count.
7. **Follow them.** `Tracker` ties the bumps of each ping to the ones before.
8. **Choose one** for the big number: whichever has been loudest over the last few seconds, and very close is suspicious. If others come within 2 dB of it, the nearest of them wins. If one is as loud as the winner, the page calls it a close call and names both.

## How the 3D scan works

A phone that's held still can't tell where an echo comes from. One that's swept around at arm's length can, because then it's known where it is: an arm's length from the shoulder, in the direction it points. Swing it toward a wall and the wall's echo comes closer by nearly an arm's length. Swing it away and the echo moves off again. How much closer, in which direction, fits only one place for that wall.

`app/scan.js` works that out, from pings that come out of step 5 above and the angles that the phone's motion sensors give:

1. **Turn loudness into votes.** The loudest echo of a ping gets 1, what's 17 dB below it gets 0. So no single loud echo can decide anything.
2. **Take out what never changes.** Whoever holds the phone, for one, is always at the same distance from it.
3. **Count.** For a direction and a distance from the shoulder, each ping says where the echo of a wall there should be. If it's there in most pings, the wall is too.
4. **Fit a box.** Of all ways to turn four walls, and the three best distances for each, take the one that gets the most votes, also from the edges where the walls meet.
5. **Measure it again with sound that bounces back and forth.** Between two walls that face each other, that always takes the same time, wherever the phone is. So the average of all pings has a bump at the room's length, one at its width, one at its height, and more for the ways from edge to edge. The arm's length that makes the box fit those bumps is the right one.
6. **Say how sure it is.** The box always has six sides, also where a room is open. Five signs tell a real one: its votes, those of its edges, whether it's heard from well past it, whether sound bounces back and forth between it and the side across, and how near it is. `Scanner.sure()` adds them up. A length is sure when both its sides clearly are, and it has its bump. If all six sides together get no more votes than noise would give them, there's no room.

The bars and weights in there were chosen on 260 pretend sweeps, and the numbers below come from 200 others. A real phone may need different ones.

The glow in the picture is step 3 for a thousand directions, without any box. What lies behind a wall is left out, because that's sound that bounced more than once.

## Numbers

At 48,000 samples a second, which is usual for phones:

| | Chirp | Quiet |
| --- | --- | --- |
| Sweeps | 3.3 to 13.7 kHz | 16.4 to 21.2 kHz |
| Listens to | 4 to 13 kHz | 17 to 20.6 kHz |
| Length | 20 ms | 60 ms |
| Blind below | 13 cm, 9 once the ring is out | 20 cm, 14 once the ring is out |

| | 5 and 10 ft | 20 ft |
| --- | --- | --- |
| Pings a second | 5.9 | 2.9 |
| Time for each | 171 ms | 341 ms |

One step on the distance scale is 7 mm, and readings fall between steps. The speaker and the mic are taken to be 2 cm apart. **Correction** makes up for phones where that's off.

## Decisions and why

| Decision | Why |
| --- | --- |
| Time from the direct path | How long a phone takes to play and to record is unknown, large, and different every time. Both spikes go through the same delay, so it cancels out |
| The chirp rises | A small speaker distorts. With a rising chirp that lands before the direct path, where it can't look like an echo |
| The ring is learned only while far echoes move | Then the phone is moving, and whatever stays put close in must be the phone itself. Held still, a hand or a table up close would be learned away |
| Very close echoes score lower | Until the ring is known it's often the loudest thing there is. In 24 of 60 pretend rooms it beat the wall before this |
| Loudness is averaged over about 16 pings before choosing | In a real room, clutter can be as loud as the wall for a moment. It flickers when the hand trembles, and the wall doesn't |
| A ping that's suddenly louder all over is left out | A bang, a tap on the phone or a voice would flood the average for seconds. If it lasts for more than three pings, it's taken for real |
| Of the loudest, the nearest | Where walls meet, their corner answers about as loudly as they do, and is always farther away. Before this, 9 of 10 wrong picks in messy rooms were too far, or nothing |
| Quiet takes its starting point from Chirp | Whatever is close to the speaker blurs the direct path, and Chirp is three times sharper than Quiet. On a real phone, Quiet read 1 to 2 inches longer than Chirp at the same spot. All chirps of a run start on one beat, so the direct path has to arrive at the same point of it in both, and the difference is Quiet's error |
| Motion chooses by the last pings, and has a higher bar | With the lower one it showed ghosts of where somebody just was |
| Adding pings together is a last resort | It brings out echoes in noise, but smears anything that moves. So it waits until noise hides the echoes. It used to step in for clutter too, and made things worse |
| Left, then right, then the louder one | With both speakers on, every echo comes twice |
| Farther range, slower pings | Late echoes of one ping mustn't run into the next. Real sounders do the same |
| Zero at the top of the chart | That's how depth sounders draw it, and with the screen flipped the top is the end with the speaker |
| A way in without the audio thread | `mic-tap.js` can be blocked by a page's security rules. Then the older, deprecated way takes over |
| The 3D scan goes by an arm | Walking around with the camera keeping track would do more, but few browsers can. An arm is something everybody has |
| A farther wall needs more votes | Sound that bounced off two walls looks like a wall behind the real one. Without this, 94 instead of 99 of 100 surfaces came out right |
| Five signs of a real side, not votes alone | In rooms with a side missing, votes alone refused 1 of 2 made-up walls at the price of 1 in 25 real ones. Together the signs refuse 9 of 10 for the same price |
| The scan turns the screen upside down | The charging port has to point away. Whoever wants to read the screen then turns the phone around by themselves |
| The scan uses Chirp only | Quiet is nearly three times as blurry, and misplaces what moves |
| A ping of a scan waits for an angle from after it | Sound and angles come in on separate ways, and a busy phone hands them over late |
| A report to copy | Nobody could test on a real phone while this was built. The report says what the phone heard, in numbers |

## Measured in simulation

On December 31, 2026, with the tests in this repo. None of it is a real phone.

| What | Result |
| --- | --- |
| Right wall, out of 200 tidy rooms | Chirp 198, Quiet 199 |
| Typical error when it's the right wall | Chirp 1.3 mm, Quiet 2.6 mm. 95% under 9 mm |
| Right wall, out of 150 messy rooms, at 10 ft | Chirp 124, Quiet 137. Choosing by loudness alone, as it did at first: 89 and 106 |
| The same at 20 ft | Chirp 105, Quiet 123. At first: 64 and 67 |
| Quiet on a pretend phone that fools it by 4 cm | Within 1 cm once Chirp has played in the same run, and in later runs |
| A bang in a messy room | The number leaves the wall in 2 of 17 rooms in Chirp and 3 of 18 in Quiet. Before bangs were left out: 16 and 6 |
| The whole page, walls from 0.5 to 4.6 m | Every one right to the nearest half inch |
| Muted speaker | Never thought it heard a chirp |
| Walking at a wall at 0.8 m/s | Within 10 cm on 35 of 36 pings |
| 777 samples lost | One ping skipped, then right again |
| Motion, empty rooms | No false movement in 912 pings |
| Motion, somebody pacing 1.1 to 2.9 m away | In the right place on 54% of pings in Chirp, 83% in Quiet |
| Motion, somebody sitting still but breathing | At 1.5 m, seen on 85% of pings in Chirp, 98% in Quiet. At 2.5 m, 8% and 68% |
| A wall gliding at 1 m/s, while it moves | Chirp 1.7 cm off, Quiet 19 to 24 cm |
| Time for a ping | 1 to 3 ms of 171. With the JavaScript compiler off, about 13 |
| 3D scan, 20 seconds in each of 100 messy rooms | 571 of 600 walls, floors and ceilings in the right place, and 6 that aren't there. All six sides in 77 rooms |
| 3D scan, lengths it was sure of in those | 247 of 300. Typically 2 mm off, and 3 of them by more than 10 cm |
| 3D scan, 14 seconds | 277 of 300 |
| 3D scan, one side of the room open | 228 of the 250 that are there, and in 13 of 50 rooms a wall that isn't |
| 3D scan, a phone that's held still or hears only noise | No room, in any of 380 tries |
| 3D scan, the whole page in a tidy pretend room | 4.196 by 3.300 by 2.450 m, in a room of 4.20 by 3.30 by 2.45 |

The pretend rooms come out the same on every run. Times depend on the computer.

## Heard by a real phone

Seven reports from one phone, on December 31, 2026. Two could be compared with a real wall, by eye. Nobody has used a tape measure yet.

| The wall was at about | Chirp said | Quiet said |
| --- | --- | --- |
| 5 ft 8 in | 5 ft 8 in | |
| 4 ft | 4 ft 0 in | 4 ft 2 in |

In another one, without a real distance, Chirp said 4 ft 11½ in and Quiet about an inch more. That was before Quiet lined itself up with Chirp.

And all of them together:

| What | Result |
| --- | --- |
| Pings on which it heard its own chirp | 745 of 745, never too loud. The last three came with the volume turned down |
| The sound it got | 48 kHz through the audio worklet, unfiltered |
| Speaker | The right one every time: 10 times as loud at the mic as the left in Chirp or more, 3 to 4 times in Quiet |
| The phone's own ring | Strong up to 4 inches, gone by 2 feet |
| From 2 to 3½ feet | Next to nothing |
| Beyond that | Echoes everywhere. The loudest stood 5 to 14 dB above the typical level, and in the tidy pretend rooms it's over 30 |

The first three were made when it still chose by loudness alone. In Chirp there was no clear winner then. The others came after that changed. At 10 ft, the number stayed within a centimeter for 4 seconds in Chirp and for 7 in Quiet, on an echo nearly twice as loud as the next one.

`tests/support/messy-room.mjs` is tuned to the first three. How much a phone beams its sound is a guess in it, and so is how hard the walls are.

## Known limits

- **Distance only, unless it's swept around.** Held still it knows no direction, so the floor, the ceiling and side walls all show up.
- **The 3D scan is blurry.** Two things closer together than about 20 degrees, seen from the shoulder, run into one. So it shows walls, and a glow for big furniture.
- **The 3D scan believes in boxes.** Other shapes come out as the nearest box, and where a room is open it may put a wall.
- **The 3D scan needs steady feet.** Somebody who drifts by 4 inches each way while turning gets 3 of 4 surfaces, and fewer lengths it's sure of.
- **In a messy room it can pick the wrong echo.** When it says nothing about that, it's right on 82% of pings in Chirp and 91% in Quiet. When it says it's a close call, on 60%.
- **Under a foot it can misread.** With a wall at 22 cm, one of four pretend phones reads 24.
- **Things close together run into one:** within about 2 inches in Chirp and 4 in Quiet, by calculation.
- **Quiet misplaces what moves.** Movement shifts the pitch of an echo, and a long chirp takes that for distance. At a slow walk, 1 m/s, the reading is 7 to 9 inches off: too near for something coming closer, too far for something leaving. In Chirp it's under an inch. At rest there's no error. `tests/logic/gliding.mjs` measures it.
- **Quiet can stay half an inch off** after lining up. A speaker may hold back high sounds a little longer than low ones, and that can't be told from a shifted starting point. The browser's pretend speaker does, and it makes 1.2 cm there.
- **Temperature matters a little.** 10 °F off is about 1% off.
- **Loud noise wins in the end.** It then reads something nearer, or nothing.
- **Soft things barely echo.** That's physics, not the page.

## Where it came from

Claude built it in a chat on December 31, 2026, as a page on claude.ai. It moved here the same day with the app unchanged and the tests tidied up.
