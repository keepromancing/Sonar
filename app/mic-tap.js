/* Runs on the audio thread. Passes mic samples to the page in short runs, each
   stamped with the audio clock so the page can tell if it is falling behind. */
class MicTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.run = new Float32Array(1024);
    this.n = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    const len = ch ? ch.length : 128;        // silence still takes up time
    for (let i = 0; i < len; i++) {
      this.run[this.n++] = ch ? ch[i] : 0;
      if (this.n === this.run.length) {
        this.port.postMessage({ t: currentTime, x: this.run });
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic-tap', MicTap);
