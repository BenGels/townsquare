// Runs in the audio thread, so it works in background tabs as well.
/* global AudioWorkletProcessor, registerProcessor, sampleRate */

const BLOCK = 128; // samples in every call of process()
const WINDOW = 0.025; // the volume is measured over this time
const HOLD = 0.35; // stay open between words
const ATTACK = 0.01; // time to open and to close, without a click
const RELEASE = 0.15;

/**
 * Lets sound pass only while it is louder than a level. The sound is delayed
 * by the time it takes to measure it, so the start of a word is not lost.
 */
class Gate extends AudioWorkletProcessor {
  constructor({ processorOptions: { level } }) {
    super();
    this._level = level;
    this._count = Math.ceil((WINDOW * sampleRate) / BLOCK);
    this._energies = new Float32Array(this._count);
    this._blocks = []; // the delayed sound, per block and channel
    this._index = 0;
    this._gain = 0;
    this._hold = 0;
    this.port.onmessage = ({ data }) => (this._level = data);
  }

  _isOpen(input) {
    let energy = 0;
    input.forEach((samples) => {
      for (const sample of samples) energy += sample * sample;
    });
    this._energies[this._index] = energy / (BLOCK * input.length || 1);
    let sum = 0;
    for (const value of this._energies) sum += value;
    const volume = Math.sqrt(sum / this._count);
    if (volume >= this._level) {
      this._hold = HOLD * sampleRate;
    } else if (this._hold > 0) {
      this._hold -= BLOCK;
    }
    return !this._level || this._hold > 0;
  }

  process([input], [output]) {
    const isOpen = this._isOpen(input);
    const delayed = this._blocks[this._index];
    this._blocks[this._index] = input.map((samples) => samples.slice());
    this._index = (this._index + 1) % this._count;

    const step = isOpen
      ? 1 / (ATTACK * sampleRate)
      : -1 / (RELEASE * sampleRate);
    let gain = this._gain;
    for (let i = 0; i < BLOCK; i++) {
      gain = Math.min(1, Math.max(0, gain + step));
      output.forEach((samples, channel) => {
        const source = delayed && (delayed[channel] || delayed[0]);
        samples[i] = source ? source[i] * gain : 0;
      });
    }
    this._gain = gain;
    return true;
  }
}

registerProcessor("gate", Gate);
