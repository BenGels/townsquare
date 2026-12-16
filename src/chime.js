let context;

/** Play two soft, rising notes to announce something without startling. */
export default async function playChime() {
  try {
    context = context || new AudioContext();
    if (context.state === "suspended") await context.resume();
    [587.33, 880].forEach((frequency, index) => {
      const start = context.currentTime + 0.02 + index * 0.16;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      // fade in and out, otherwise the notes would click
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.65);
    });
  } catch (err) {
    console.log("could not play sound", err);
  }
}
