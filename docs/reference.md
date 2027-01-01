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
7. **Follow them.** `Tracker` ties the bumps of each ping to the ones before, and decides which the big number shows: loud is good, standing clear of the clutter is better, and very close is suspicious.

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
| Adding pings together is a last resort | It brings out echoes in noise, but smears anything that moves |
| Left, then right, then the louder one | With both speakers on, every echo comes twice |
| Farther range, slower pings | Late echoes of one ping mustn't run into the next. Real sounders do the same |
| Zero at the top of the chart | That's how depth sounders draw it, and with the screen flipped the top is the end with the speaker |
| A way in without the audio thread | `mic-tap.js` can be blocked by a page's security rules. Then the older, deprecated way takes over |
| A report to copy | Nobody could test on a real phone while this was built. The report says what the phone heard, in numbers |

## Measured in simulation

On December 31, 2026, with the tests in this repo. None of it is a real phone.

| What | Result |
| --- | --- |
| Right wall, out of 200 random phones and rooms | Chirp 197, Quiet 200 |
| Typical error when it's the right wall | Chirp 1.3 mm, Quiet 2.6 mm. 95% under 8 mm |
| The whole page, walls from 0.5 to 4.6 m | Every one right to the nearest half inch |
| Muted speaker | Never thought it heard a chirp |
| Walking at a wall at 0.8 m/s | Within 10 cm on every ping |
| 777 samples lost | One ping skipped, then right again |
| Motion, empty rooms | No false movement in 912 pings |
| Motion, somebody pacing 1.1 to 2.9 m away | In the right place on 54% of pings in Chirp, 83% in Quiet |
| Motion, somebody sitting still but breathing | At 1.5 m, seen on 85% of pings in Chirp, 98% in Quiet. At 2.5 m, 8% and 68% |
| A wall gliding at 1 m/s, while it moves | Chirp 1.7 cm off, Quiet 19 to 24 cm |
| Time for a ping | 1 to 2 ms of 171. With the JavaScript compiler off, about 9 |

The pretend rooms come out the same on every run. Times depend on the computer.

## Known limits

- **Distance only.** No direction, so the floor, the ceiling and side walls all show up.
- **Under a foot it can misread.** With a wall at 22 cm, two of four pretend phones read 27 and 32.
- **Things close together run into one:** within about 2 inches in Chirp and 4 in Quiet, by calculation.
- **Quiet misplaces what moves.** Movement shifts the pitch of an echo, and a long chirp takes that for distance. At a slow walk, 1 m/s, the reading is 7 to 9 inches off: too near for something coming closer, too far for something leaving. In Chirp it's under an inch. At rest there's no error. `tests/logic/gliding.mjs` measures it.
- **Temperature matters a little.** 10 °F off is about 1% off.
- **Loud noise wins in the end.** It then reads something nearer, or nothing.
- **Soft things barely echo.** That's physics, not the page.

## Where it came from

Claude built it in a chat on December 31, 2026, as a page on claude.ai. It moved here the same day with the app unchanged and the tests tidied up.
