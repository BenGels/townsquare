// The sounds for the end of the game, made here so nothing has to be loaded.
let context;

/** one tone that swells and fades */
const tone = (out, { frequency, at, length, volume, type = "sine", to }) => {
  const start = context.currentTime + 0.05 + at;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (to) oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain).connect(out);
  oscillator.start(start);
  oscillator.stop(start + length + 0.05);
};

// a bell has overtones that don't fit together
const bell = (out, frequency, at, length, volume) =>
  [
    [1, 1],
    [2.02, 0.5],
    [2.76, 0.3],
    [5.4, 0.12],
  ].forEach(([factor, part]) =>
    tone(out, {
      frequency: frequency * factor,
      at,
      length: length / Math.sqrt(factor),
      volume: volume * part,
    }),
  );

const SOUNDS = {
  // bells climb up to a bright chord
  good(out) {
    [261.63, 329.63, 392, 523.25, 659.25].forEach((frequency, index) =>
      bell(out, frequency, index * 0.17, 1.8, 0.07),
    );
    [261.63, 392, 523.25, 659.25, 783.99].forEach((frequency) =>
      tone(out, { frequency, at: 0.95, length: 4, volume: 0.05, type: "triangle" }),
    );
    bell(out, 1046.5, 1, 3.5, 0.06);
  },
  // the clock tower tolls, below it something growls
  evil(out) {
    [0, 1.5, 3].forEach((at) => bell(out, 98, at, 3.4, 0.16));
    [
      [73.42, 49],
      [77.78, 51.9],
      [110, 73.42],
    ].forEach(([frequency, to]) =>
      tone(out, { frequency, to, at: 0.1, length: 5, volume: 0.05, type: "sawtooth" }),
    );
  },
};

/** Play the sound for the team that won. */
export default async function playFanfare(team) {
  try {
    context = context || new AudioContext();
    if (context.state === "suspended") await context.resume();
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = team === "evil" ? 900 : 6000;
    filter.connect(context.destination);
    SOUNDS[team](filter);
  } catch (err) {
    console.log("could not play sound", err);
  }
}
