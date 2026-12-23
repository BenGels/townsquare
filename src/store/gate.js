// Keeps quiet sounds like breathing and typing out of our microphone.
// a file of its own: the server allows no code inside of other addresses
import workletUrl from "./gate.worklet.js?url&no-inline";

// The setting is a position from 0 (off) to 100 on a scale in decibels, as
// loudness is heard that way.
const QUIETEST = -60;
const LOUDEST = -10;
/** speech is well above, breathing and most keyboards are below */
export const DEFAULT_GATE = 48; // -36 dB
const START_TIMEOUT = 2000;

/** the position of a volume (0 to 1) on the scale, 0 to 100 */
export const positionOf = (volume) => {
  const decibels = 20 * Math.log10(Math.max(volume, 1e-6));
  const position = ((decibels - QUIETEST) / (LOUDEST - QUIETEST)) * 100;
  return Math.min(100, Math.max(0, position));
};

/** the volume for a position, 0 lets everything pass */
export const volumeOf = (position) =>
  position > 0
    ? 10 ** ((QUIETEST + (position / 100) * (LOUDEST - QUIETEST)) / 20)
    : 0;

/** the remembered setting */
export const loadGate = () => {
  const saved = parseFloat(localStorage.getItem("voiceGate"));
  return saved >= 0 && saved <= 100 ? saved : DEFAULT_GATE;
};

const timeout = () =>
  new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error("timeout")), START_TIMEOUT);
  });

/**
 * Put a gate behind a microphone.
 * @param source track of the microphone
 * @param position on the scale
 * @param onChange the browser paused or resumed the gate
 * @returns null if the browser can't do it
 */
export async function openGate(source, position, onChange) {
  let context = null;
  try {
    context = new AudioContext();
    await Promise.race([context.audioWorklet.addModule(workletUrl), timeout()]);
    const node = new AudioWorkletNode(context, "gate", {
      processorOptions: { level: volumeOf(position) },
    });
    const destination = context.createMediaStreamDestination();
    context
      .createMediaStreamSource(new MediaStream([source]))
      .connect(node)
      .connect(destination);
    // without a click on the page or after a phone call it may be paused
    if (context.state !== "running") {
      await Promise.race([context.resume(), timeout()]).catch(() => {});
    }
    let isFailed = false;
    node.onprocessorerror = () => {
      isFailed = true;
      onChange();
    };
    context.onstatechange = () => {
      if (context.state !== "closed") onChange();
    };
    return {
      track: destination.stream.getAudioTracks()[0],
      get isRunning() {
        return !isFailed && context.state === "running";
      },
      resume: () => context.resume().catch(() => {}),
      setPosition: (value) => node.port.postMessage(volumeOf(value)),
      close: () => context.close().catch(() => {}),
    };
  } catch (err) {
    console.log("no gate for the microphone", err);
    if (context) context.close().catch(() => {});
    return null;
  }
}
