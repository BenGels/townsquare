const test = require("node:test");
const assert = require("node:assert/strict");
const { createScripts, ScriptError } = require("./scripts");

const catfishing = {
  pk: 23846,
  script_id: 3,
  name: "Catfishing",
  version: "11.1.10",
  script_type: "Full",
  author: "Emily",
  content: [{ id: "_meta", name: "Catfishing" }, { id: "chef" }, "imp"],
};

function setup(answer) {
  const urls = [];
  const scripts = createScripts(async (url) => {
    urls.push(url);
    return answer(url);
  });
  return { scripts, urls };
}

test("searching gives a short list without the characters", async () => {
  const { scripts, urls } = setup(() => ({ results: [catfishing] }));
  const results = await scripts.search(" cat fish ");
  assert.match(urls[0], /\?format=json&search=cat%20fish$/);
  assert.deepEqual(results, [
    {
      id: 23846,
      url: "https://www.botcscripts.com/script/3/11.1.10",
      name: "Catfishing",
      author: "Emily",
      version: "11.1.10",
      type: "Full",
      characters: 2,
    },
  ]);
});

test("loading gives the JSON of the script", async () => {
  const { scripts, urls } = setup(() => catfishing);
  const script = await scripts.load("23846");
  assert.match(urls[0], /\/api\/scripts\/23846\/\?format=json$/);
  assert.equal(script.name, "Catfishing");
  assert.deepEqual(script.content, catfishing.content);
});

test("invalid requests never reach the site", async () => {
  const { scripts, urls } = setup(() => ({ results: [] }));
  await assert.rejects(scripts.search("a"), ScriptError);
  await assert.rejects(scripts.search("x".repeat(101)), ScriptError);
  await assert.rejects(scripts.load("../accounts"), ScriptError);
  await assert.rejects(scripts.load("1?x=2"), ScriptError);
  assert.equal(urls.length, 0);
});

test("unusable answers are refused", async () => {
  const { scripts } = setup(() => ({ content: "nope" }));
  await assert.rejects(scripts.load(5), ScriptError);
  assert.deepEqual(await scripts.search("abc"), []);
});
