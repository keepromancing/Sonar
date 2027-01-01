# Pocket sonar

One page that turns a phone into a sonar. It chirps through the speaker, listens with the mic, and shows how far away walls and things are, in feet or meters.

- **Measure** reads the distance to the nearest strong echo. Tap another one, under the chart or on it, to follow that instead.
- **Motion** learns a still room in about two seconds, then shows only what moves.
- **3D scan** makes a picture of the room you stand in. Hold the phone out, turn around once, and it draws the walls, the floor and the ceiling, and says how big the room is.
- **Chirp** is a short rising chirp anybody can hear. **Quiet** chirps between 17 and 21 kHz, which most adults can't hear. Kids, cats and dogs can.

The chart is drawn like a depth sounder's. The phone is at the top, farther is down, and the newest ping is on the right.

## How sure is it?

**It hasn't been checked against a tape measure yet.** On a real phone it hears its own chirp on every ping. Both times somebody compared Chirp with a real wall, by eye, it was right. But real rooms turned out far messier than the pretend ones it was built with: corners and furniture answer almost as loudly as the wall. In pretend rooms made as messy as that, it shows the right wall about 8 times in 10. When another echo is about as loud, it says **Close call** and names that one too.

In a tidy pretend room, it reads walls from 1½ to 15 feet away to the nearest half inch.

**The 3D scan has never been tried on a real phone.** In pretend rooms as messy as real ones, it finds 19 of 20 walls, floors and ceilings in 20 seconds. Lengths it's sure of are usually right to half an inch, and about 1 in 50 is far off. Lengths it isn't sure of get a **~**.

For scale, [BatMapper](https://researchconnect.suny.edu/en/publications/batmapper-acoustic-sensing-based-indoor-floor-plan-construction-u/), a phone sonar that researchers built in 2017, got within 1 to 2 cm at up to about 4 m. Take that as the best case.

Don't use it where a wrong number could hurt somebody.

## Run it

On a phone, open https://keepromancing.github.io/Sonar/app/ in Chrome or Safari and tap **Start sonar**. The scanner is behind **3D scan**, in the top right corner. That's what's on `main`.

To work on it, use a computer with Python:

    python3 -m http.server 8206 --directory app

Then open http://localhost:8206 and tap **Start sonar**. There is nothing to install and nothing to build.

Browsers only hand out a microphone over https or from the same computer. So a phone that opens the page from your computer gets no mic.

## Get a good reading

1. Turn media volume up and Bluetooth off. The chirp has to come out of the phone's own speaker.
2. Point the end with the charging port at the wall. The main speaker and mic are there.
3. Tap **Flip screen** to read it right way up from behind.
4. Hold it away from yourself. You echo too.
5. Use the shortest range that reaches. In a cluttered room, try **Quiet**: high sounds spread less, so it hears less of the clutter.
6. Before you rely on **Quiet**, switch to it from **Chirp** once while the sonar runs. On its own it can read an inch or two off. The switch lines the two up, and it remembers.

Hard, flat things answer clearly. Curtains, sofas and clothes swallow most of the sound.

## Scan a room

1. Stand in the middle of the room. Media volume up, Bluetooth off, as above.
2. Tap **Start scan**. The screen turns upside down, so that you turn the phone around: the charging port points away from you.
3. Hold it straight out, by the other end. Turn slowly all the way around on one spot, and keep tipping the phone up to the ceiling and down to the floor.

The dots show where you haven't pointed yet. It stops by itself after 15 to 25 seconds, and the phone buzzes. Then drag the room to look around.

It needs the phone's motion sensors. Some browsers keep those from pages until you allow them in the site settings. The page says so if that's the case.

## What it can't do

- **Tell direction while it's held still.** One speaker and one mic give distance only, so side walls, the floor and the ceiling show up too. The 3D scan gets direction from moving.
- **See the last few inches.** The phone hears itself first, which covers anything nearer than about 5 inches, or 8 in Quiet.
- **Look into water or through walls.** Sound in air bounces off both.
- **Scan small things or odd shapes.** The 3D scan looks for a room with four square corners. Big furniture shows as a glow at best.

## Privacy

Sound is worked out on the device. It isn't recorded, kept or sent anywhere, and the mic is off unless the page says **Live**. Settings stay in the browser. The one thing the page asks another site for is its lettering, from Google Fonts.

**Copy a report** makes a text with echo levels, the last 40 readings, settings and the browser's version, for finding out what went wrong. Tap Stop first, while the phone still points at the wall: the report describes the last moment it listened. It has no sound in it, and it goes nowhere unless you paste it somewhere. The one from a 3D scan also holds the scan: where the phone pointed, and roughly how loud the echoes were at each distance. From that, anybody can work out the size of the room.

## Changing it

[AGENTS.md](AGENTS.md) has the rules, a map of the code and the traps, for people and AI agents alike. [docs/reference.md](docs/reference.md) explains how it works and why, [docs/style-guide.md](docs/style-guide.md) how it looks and talks, and [docs/backlog.md](docs/backlog.md) what's open.

The page is plain HTML, CSS and JavaScript in `app/`. Edit a file and reload.

## Testing

    npm install
    npx playwright install chromium
    npm test

The first two are needed once. If there's a Chromium on the computer already, skip the second line and put its path in `CHROME`.

`npm test` takes about eight minutes. Its three parts also run alone:

- `npm run logic` tests the sonar by itself, in pretend rooms. About a minute and a half.
- `npm run browser` works the whole page, with a pretend room on its mic. About five minutes.
- `npm run look` takes pictures at every size, and checks that everything can be read and tapped. About a minute and a half.

Each says what it found, and ends with an error if something is off. GitHub runs all three on every pull request.

## License

[MIT](LICENSE). The lettering is Saira by Omnibus-Type, under the SIL Open Font License.
