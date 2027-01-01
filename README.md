# Pocket sonar

One page that turns a phone into a sonar. It chirps through the speaker, listens with the mic, and shows how far away walls and things are, in feet or meters.

- **Measure** reads the distance to the strongest echo. Tap another one, under the chart or on it, to follow that instead.
- **Motion** learns a still room in about two seconds, then shows only what moves.
- **Chirp** is a short rising chirp anybody can hear. **Quiet** chirps between 17 and 21 kHz, which most adults can't hear. Kids, cats and dogs can.

The chart is drawn like a depth sounder's. The phone is at the top, farther is down, and the newest ping is on the right.

## How sure is it?

**It hasn't been checked on a real phone yet.** Everything so far is simulation: pretend phones in pretend rooms, and the whole page in a real browser with a pretend room wired to its mic. There it reads walls from 1½ to 15 feet away to the nearest half inch. Real rooms are messier.

For scale, [BatMapper](https://researchconnect.suny.edu/en/publications/batmapper-acoustic-sensing-based-indoor-floor-plan-construction-u/), a phone sonar that researchers built in 2017, got within 1 to 2 cm at up to about 4 m. Take that as the best case.

Don't use it where a wrong number could hurt somebody.

## Run it

Browsers only hand out a microphone over https or from the same computer. On a computer with Python:

    python3 -m http.server 8206 --directory app

Then open http://localhost:8206 and tap **Start sonar**. There is nothing to install and nothing to build.

Opened from a phone at the computer's network address, the page loads but gets no mic. A public https address is step 4 of [the plan](docs/backlog.md#the-plan).

## Get a good reading

1. Turn media volume up and Bluetooth off. The chirp has to come out of the phone's own speaker.
2. Point the end with the charging port at the wall. The main speaker and mic are there.
3. Tap **Flip screen** to read it right way up from behind.
4. Hold it away from yourself. You echo too.

Hard, flat things answer clearly. Curtains, sofas and clothes swallow most of the sound.

## What it can't do

- **Tell direction.** One speaker and one mic give distance only, so side walls, the floor and the ceiling show up too.
- **See the last few inches.** The phone hears itself first, which covers anything nearer than about 5 inches, or 8 in Quiet.
- **Look into water or through walls.** Sound in air bounces off both.

## Privacy

Sound is worked out on the device. It isn't recorded, kept or sent anywhere, and the mic is off unless the page says **Live**. Settings stay in the browser. The one thing the page asks another site for is its lettering, from Google Fonts.

**Copy a report** makes a text with echo levels, settings and the browser's version, for finding out what went wrong. It has no sound in it, and it goes nowhere unless you paste it somewhere.

## Changing it

[AGENTS.md](AGENTS.md) has the rules, a map of the code and the traps, for people and AI agents alike. [docs/reference.md](docs/reference.md) explains how it works and why, [docs/style-guide.md](docs/style-guide.md) how it looks and talks, and [docs/backlog.md](docs/backlog.md) what's open.

The page is plain HTML, CSS and JavaScript in `app/`. Edit a file and reload.

## Testing

    npm install
    npx playwright install chromium
    npm run logic
    npm run browser
    npm run look

The first two are needed once. `logic` tests the sonar in Node, in under a minute. `browser` works the whole page, in about three minutes. `look` takes pictures at every size. If there's a Chromium on the computer already, skip the second line and put its path in `CHROME`.

**The tests print what they found. They don't fail by themselves yet,** so read the numbers and compare them with [the last ones](docs/reference.md#measured-in-simulation). Making them pass or fail is the next step.

## License

[MIT](LICENSE). The lettering is Saira by Omnibus-Type, under the SIL Open Font License.
