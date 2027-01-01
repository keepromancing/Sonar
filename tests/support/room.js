// Runs in the page before the app does. It takes whatever the app plays, sends it through a
// pretend room, and hands the result back as "the microphone". The app itself isn't changed.
//
// window.__room is the handle for tests:
//   wall.to(metres, seconds)   slide the wall there
//   put(metres, loudness)      add something, and get the same handle for it
//   near(metres, loudness)     something right at the speaker, that far around for the sound
//   volume, vol                how loud the speaker is: before the start, and while it runs
//   hiss                       how loud the noise is. Turn it up for a bang
//   refuse                     the name of the error that asking for the mic should give
(() => {
  const AC = window.AudioContext;
  const connect = AudioNode.prototype.connect;
  const room = window.__room = { c: 331.3 * Math.sqrt(1 + 21 / 273.15), gap: 0.02, ctx: null, volume: 1, asked: null, stopped: 0 };
  const LATE = 0.003; // seconds added to every path, so that none is shorter than the delay line can do

  function build() {
    const r = room.ctx = new AC();
    room.mic = r.createMediaStreamDestination();
    room.mic.channelCount = 1;

    // A small speaker doesn't play every pitch equally loud.
    let tail = room.mic;
    for (const [frequency, Q, gain] of [[5200, 5, 5], [8900, 7, -5], [11800, 6, 4], [18500, 6, 4]]) {
      const b = r.createBiquadFilter();
      b.type = 'peaking';
      b.frequency.value = frequency;
      b.Q.value = Q;
      b.gain.value = gain;
      connect.call(b, tail);
      tail = b;
    }
    room.sum = r.createGain();
    connect.call(room.sum, tail);
    room.L = r.createGain();
    room.R = r.createGain();

    // Hiss, and more of it at the low end
    const buffer = r.createBuffer(1, r.sampleRate * 3, r.sampleRate);
    const d = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      low += 0.06 * (w - low);
      d[i] = 0.5 * w + 3 * low;
    }
    const hiss = r.createBufferSource();
    hiss.buffer = buffer;
    hiss.loop = true;
    const level = room.hiss = r.createGain();
    level.gain.value = 0.0015;
    connect.call(hiss, level);
    connect.call(level, room.mic);
    hiss.start();

    const path = (from, metres, loudness) => {
      const delay = r.createDelay(0.2);
      const gain = r.createGain();
      delay.delayTime.value = metres / room.c + LATE;
      gain.gain.value = loudness;
      connect.call(from, delay);
      connect.call(delay, gain);
      connect.call(gain, room.sum);
      return (to, seconds = 0.05) => delay.delayTime.linearRampToValueAtTime(to / room.c + LATE, r.currentTime + seconds);
    };

    // The right speaker sits beside the mic. The left one is the earpiece, at the far end of the phone.
    const DIRECT = 0.3;
    path(room.R, room.gap, DIRECT);
    path(room.L, 0.15, DIRECT * 0.13);
    // The phone's own ring
    for (const [metres, g] of [[0.05, -0.18], [0.09, 0.12], [0.14, -0.07], [0.2, 0.05]]) path(room.R, metres, DIRECT * g);

    room.near = (metres, g) => { path(room.R, metres, DIRECT * g); };

    const trip = (metres) => Math.sqrt(4 * metres * metres + room.gap ** 2);
    room.put = (metres, loudness) => {
      const g = DIRECT * loudness * room.gap / trip(metres) * 1.6;
      const near = path(room.R, trip(metres), g);
      const far = path(room.L, trip(metres) + 0.1, g * 0.5);
      return { to: (there, seconds) => { near(trip(there), seconds); far(trip(there) + 0.1, seconds); } };
    };
    room.wall = room.put(1.5, 0.85);
    // Whoever holds the phone, a table, and a wall off to the side
    room.put(0.45, 0.16);
    room.put(1.05, 0.15);
    room.put(2.6, 0.2);
  }

  // Whatever goes to the speakers also goes into the room.
  AudioNode.prototype.connect = function (to, ...rest) {
    const result = connect.call(this, to, ...rest);
    const silent = this instanceof GainNode && this.gain.value === 0;
    if (to instanceof AudioDestinationNode && room.ctx && this.context !== room.ctx && !silent) {
      const out = this.context.createMediaStreamDestination();
      out.channelCount = 2;
      connect.call(this, out);
      const back = room.ctx.createMediaStreamSource(out.stream);
      const split = room.ctx.createChannelSplitter(2);
      room.vol = room.ctx.createGain();
      room.vol.gain.value = room.volume;
      connect.call(back, room.vol);
      connect.call(room.vol, split);
      connect.call(split, room.L, 0);
      connect.call(split, room.R, 1);
    }
    return result;
  };

  navigator.mediaDevices.getUserMedia = async (want) => {
    room.asked = want;
    if (room.refuse) throw new DOMException('refused by the test', room.refuse);
    if (!room.ctx) build();
    await room.ctx.resume();
    const track = room.mic.stream.getAudioTracks()[0].clone();
    const stop = track.stop.bind(track);
    track.stop = () => { room.stopped++; stop(); };
    return new MediaStream([track]);
  };
})();
