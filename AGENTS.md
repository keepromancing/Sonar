# Guide for agents

Pocket sonar is a page that measures distances with sound. It chirps through a phone's speaker, listens with its mic, and times the echoes. A second page, the 3D scan, makes a picture of a whole room. It's a personal project, used on a phone.

Read this file first. Then, only as you need them:

| File | What it answers |
| --- | --- |
| `README.md` | What the page does, how to run it, how to get a good reading |
| `docs/reference.md` | How the sonar works, why things are the way they are, and what was measured |
| `docs/style-guide.md` | How it looks and talks. Read it before changing anything people see |
| `docs/backlog.md` | The plan, what's unproven, known weak spots, and what's undecided |

This repo is public. Keep names, addresses, devices and anything else about the owner out of it.

## Commands

```
python3 -m http.server 8206 --directory app   run it, then open http://localhost:8206
npm install                                    once, for the tests
npx playwright install chromium                once, or put the path of a Chromium you have in CHROME
npm test                                       everything, as GitHub runs it on every pull request: about eight minutes
npm run logic                                  the sonar without a page: a minute and a half
npm run browser                                both pages with a pretend room on their mic: about five minutes
node tests/logic/rooms.mjs 50 -v               fewer rooms, and what it heard in the ones it got wrong
node tests/logic/messy-rooms.mjs 150 -v        the same in messy rooms, 150 for each sound and range
node tests/logic/scan.mjs 100 -v               the 3D scan in 100 messy rooms, each on its own
node tests/browser/modes.mjs motion            only the parts with that word in their name
node --jitless tests/logic/speed.mjs           how fast it is with the JavaScript compiler off
node tests/look.mjs before                     pictures at every size, into tests/pictures/
```

Every test passes or fails by itself. Their limits sit a little under what the app does now. When you make something better, move its limit along, and the number in `docs/reference.md` too. Never loosen a limit to get a change through without saying so in the pull request.

## Where things are

```
app/index.html           the main page: layout, styles, and all the code that isn't about sound
app/engine.js            the sonar: chirp, timing, echoes, tracking. Knows nothing of pages or mics, so it runs in Node too
app/scan.html            the 3D scan's page, with its own copy of the styles and of the code for the mic
app/scan.js              the 3D scan: from pings and directions to a room. Knows nothing of pages either
app/mic-tap.js           runs on the audio thread and passes the mic's samples to the page
tests/logic/             the engine against pretend phones in pretend rooms
tests/browser/           the whole page in Chromium, as somebody would use it
tests/support/rig.mjs    the pretend phone and rooms for Node
tests/support/messy-room.mjs   a room as messy as a real one: walls that reflect each other, corners, clutter
tests/support/sweep.mjs  somebody who sweeps a phone over such a room, for the 3D scan
tests/support/rescan.mjs turns a report from a 3D scan back into the scan, to work on what a real phone heard
tests/support/room.js    the pretend room for the browser: whatever the page plays comes back through its mic
tests/support/open.mjs   opens the page and reads what's on its screen
tests/look.mjs           pictures, and a few checks of sizes
tests/support/check.mjs  makes a test pass or fail
tests/run.mjs            runs all tests in a folder. New files there are picked up by themselves
.github/workflows/tests.yml   has GitHub run them all
```

Good places to start in `app/engine.js`:

| Name | What it is |
| --- | --- |
| `BANDS` | The two sounds: what they sweep, which part is listened to, how long, and how close is too close |
| `Framer` | Cuts the endless mic stream into single pings, each starting just before its own chirp |
| `Engine.process()` | One ping in, everything known about it out. The order of work is in here |
| `_spectrum()`, `_compress()` | Undo the chirp, so that a long sound becomes a short spike at each echo |
| `_learnRing()`, `_subtractRing()` | The sound the phone makes through its own body: learned while the phone moves, then taken out |
| `_subtractStill()` | Motion: learn the still room, take it out, keep what changed |
| `_average()` | How loud each distance has been over the last few seconds. Decides between echoes in Measure |
| `_digIn()` | Adds pings together when it's too noisy for single ones |
| `_detect()` | Which bumps count as echoes |
| `Tracker.update()` | Follows each echo from ping to ping, and decides which one the big number shows |
| `simulate()` | Makes a ping for the demo |

And in `app/index.html`:

| Name | What it is |
| --- | --- |
| `start()`, `wire()`, `stop()` | The mic and the sound, on and off. `TROUBLE` has the words for what can go wrong |
| `retune()` | A new engine and a new chirp, whenever the sound or the ping rate changes |
| `lineUp()` | Gives Quiet the starting point that Chirp found. Needs all chirps of a run to start on one beat, which `retune()` sees to |
| `findSpeaker()` | Plays left, then right, and keeps the speaker that's nearest the mic |
| `result()`, `show()` | What happens with every ping, and everything the screen says about it |
| `shade()`, `draw()` | Echo strength to brightness, and the chart |
| `picks()` | The buttons under the chart, one per echo |
| `demoRoom()` | The pretend room behind the demo |
| `offerLink()`, `micState()` | What the page does where it can't have the mic |
| `changed()`, `paint()` | What every control does |

In `app/scan.js`:

| Name | What it is |
| --- | --- |
| `Scanner.add()` | One ping in, with where the phone pointed. Turns loudness into votes from 0 to 1 |
| `vote()`, `places()` | The picture: how many votes each place in the room gets |
| `flat()`, `spot()` | How well all pings agree on a flat surface somewhere, or on a corner |
| `room()` | The box that fits best: four walls, floor and ceiling |
| `size()`, `ring()` | The room's length, width and height from sound that bounces back and forth, and the arm's length along with them |
| `sure()` | Tells real sides from made-up ones |
| `pack()` | The scan as text, for the report |

And in `app/scan.html`:

| Name | What it is |
| --- | --- |
| `take()`, `conclude()` | What happens with every ping, and at the end. The demo goes through the same two |
| `felt()`, `pointed()` | The angles from the motion sensors, and which of them belongs to a ping |
| `draw()` | The whole picture, on a plain 2D canvas |
| `next()`, `report()` | What to do next, and what came out, in words |

## Rules

Each of these is deliberate. Claude chose them while building the page on December 31, 2026, and the owner hasn't gone through them one by one. Ask the owner before changing one.

1. **Nothing to install and no build step.** Plain HTML, CSS and JavaScript. Playwright and the font from npm are for the tests only.
2. **Sound never leaves the device,** and is never recorded or kept. The report has levels, distances, directions and settings only.
3. **The mic is on only while the page says Live.** It goes off on Stop, and when somebody leaves the page.
4. **Never pass off a made-up reading as a real one.** Anything simulated says Demo.
5. **Say how sure it is.** Strong, clear or faint, how steady, and what to do when there's nothing to read.
6. **Time echoes from the direct path,** never from when the chirp was played. See `docs/reference.md`.
7. **Never draw a direction that isn't known.** One speaker and one mic can't know it while the phone is held still, so no sweeping radar line. Only the 3D scan can, because it moves the phone and measures where that points. The owner asked for it.
8. **Be light enough for a phone with the JavaScript compiler off,** as in hardened browsers. Check with `--jitless`.

## Finishing a change

1. A branch named `sonar/WHAT-CHANGES`, from `main`.
2. Run the tests that touch what you changed. GitHub runs all of them on the pull request, and they have to pass.
3. If it can be seen, `node tests/look.mjs before` and `after`, and look at the pictures.
4. Fix what your change makes untrue in `README.md`, this file and `docs/`.
5. Push, and open a pull request the owner can read on a phone: what they'll notice first, then what was checked, then what isn't proven.

Don't merge, and never push to `main`. That's the owner's.

## Traps

- **Passing tests don't mean it works on a phone.** They use pretend speakers, mics and rooms. A report from a real phone is worth more than all of them.
- **Pretend walls are mirrors.** In the scanner's pretend rooms they're perfectly flat and face each other perfectly, so sound bounces back and forth between them more than it may in a real room. The sizes lean on that. Believe a real report over `tests/logic/scan.mjs`.
- **The scanner's directions are all off by the same bit.** The arm starts beside the spine, so the room comes out turned by up to 20 degrees. Nobody can tell, since it has no compass either.
- **Some browsers keep the motion sensors off** until somebody allows them for the site, and then the page has to be loaded again. `startFeeling()` notices by waiting for the first angle.
- **Tidy rooms flatter it.** In `rooms.mjs` the wall stands far clear of everything else. In reports from a real phone it hardly did. Judge which echo it picks by `messy-rooms.mjs`.
- **The Claude app can't pass its mic to a page.** There, `offerLink()` turns the Start button into Copy link, and the demo keeps running.
- **On claude.ai, allowing the mic reloads the page.** The tap that asked still ends in a refusal. So `start()` waits a moment before it calls that a no, and after the reload the page says to tap once more.
- **`HOME` in `app/index.html` is the page's address on claude.ai,** which only the owner can open. Copy link uses it, so change it when the page moves.
- **`claude-header` and `window.claude` only mean something on claude.ai.** Everywhere else they do nothing, and the page has to work without them.
- **Echo strengths are compared after making up for distance.** In `_detect()`, `amp` is louder than what the mic heard the farther away it is. Compare it only with other values from the same array.
- **The results are copies, the tracker isn't.** `out.tracks` and `out.primary` are snapshots of one ping. `engine.tracker.tracks` changes with every one.
- **The pretend walls in `tests/support/rig.mjs` jump between pings.** Real ones glide, which shifts the pitch of their echoes and matters in Quiet. `tests/logic/gliding.mjs` has one that glides, and so does the pretend room for the browser.
- **The browser tests run in real time,** because sound does, and on a slow computer a reading comes late. So don't look at the screen after a fixed time: `see()` in `open.mjs` waits until it's right and stays right.
