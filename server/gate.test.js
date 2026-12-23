// the filter for quiet sounds of the microphone, run like the browser does
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const RATE = 48000;
const BLOCK = 128;
const code = fs.readFileSync(
  path.join(__dirname, "../src/store/gate.worklet.js"),
  "utf8",
);

const createGate = (level) => {
  let Gate;
  vm.runInNewContext(code, {
    sampleRate: RATE,
    AudioWorkletProcessor: class {
      port = {};
    },
    registerProcessor: (name, processor) => (Gate = processor),
  });
  return new Gate({ processorOptions: { level } });
};

/** play a tone, returns the loudest sample that comes out */
const play = (gate, volume, seconds) => {
  let loudest = 0;
  for (let i = 0; i < (seconds * RATE) / BLOCK; i++) {
    const input = Float32Array.from(
      { length: BLOCK },
      (x, k) => volume * Math.sin(((i * BLOCK + k) / RATE) * 2 * Math.PI * 375),
    );
    const output = new Float32Array(BLOCK);
    assert.equal(gate.process([[input]], [[output]]), true);
    loudest = Math.max(loudest, ...output.map(Math.abs));
  }
  return loudest;
};

test("quiet sounds are silent, loud ones pass unchanged", () => {
  const gate = createGate(0.016);
  assert.equal(play(gate, 0.01, 1), 0);
  assert.ok(play(gate, 0.2, 1) > 0.199);
  play(gate, 0.02, 0.6); // just below, still open between words, then fades out
  assert.equal(play(gate, 0.01, 1), 0);
});

test("the start of a word is not lost", () => {
  const gate = createGate(0.016);
  play(gate, 0, 0.5);
  // the delay is about 25 ms, by then the gate is completely open
  play(gate, 0.2, 0.024);
  assert.ok(play(gate, 0.2, 0.01) > 0.19);
});

test("it stays open in short pauses", () => {
  const gate = createGate(0.016);
  play(gate, 0.2, 0.5);
  play(gate, 0, 0.2);
  play(gate, 0.01, 0.05);
  assert.ok(play(gate, 0.01, 0.05) > 0.009);
});

test("everything passes when it is off, also after a change", () => {
  const gate = createGate(0.016);
  play(gate, 0.001, 1);
  gate.port.onmessage({ data: 0 });
  play(gate, 0.001, 0.1);
  assert.ok(play(gate, 0.001, 0.1) > 0.00099);
});

test("a microphone without sound does no harm", () => {
  const gate = createGate(0.016);
  const output = new Float32Array(BLOCK).fill(1);
  assert.equal(gate.process([[]], [[output]]), true);
  assert.ok(output.every((sample) => sample === 0));
});
