// every text of the interface needs a German translation with the same values
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const de = require("../src/i18n/de.json");

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(file);
    return /\.(vue|js)$/.test(file) ? [file] : [];
  });

test("texts passed to t() are translated", () => {
  const missing = files(path.join(__dirname, "../src")).flatMap((file) => {
    const calls = fs
      .readFileSync(file, "utf8")
      .matchAll(/(?:\$t|\bt)\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g);
    return [...calls]
      .map(([, text]) => text.slice(1, -1).replace(/\\(.)/g, "$1"))
      .filter((text) => !(text in de))
      .map((text) => `${path.basename(file)}: ${text}`);
  });
  assert.deepEqual(missing, []);
});

test("translations keep the values of the text", () => {
  const values = (text) => text.match(/\{\w+\}/g) || [];
  for (const [text, translated] of Object.entries(de)) {
    for (const value of values(text)) {
      assert.ok(translated.includes(value), `${value} is missing: ${text}`);
    }
  }
});

test("messages of the server are translated", () => {
  const missing = ["accounts.js", "api.js", "scripts.js"].flatMap((name) => {
    const code = fs.readFileSync(path.join(__dirname, name), "utf8");
    return [...code.matchAll(/Error\(\s*"([^"]+)"/g)]
      .map(([, text]) => text)
      .filter((text) => !(text in de));
  });
  assert.deepEqual(missing, []);
});
