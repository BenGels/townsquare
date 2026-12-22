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

const row = (id, name, type = "Full") =>
  `<tr class="even"><td><a href="/script/${id}/1.0.0">${name} (1.0.0)</a></td>
  <td>Ann &amp; Bo</td><td>${type}</td><td><a href="/script/${id}/1.0.0/download">x</a></td></tr>`;

function setupPopular(trending, best) {
  const urls = [];
  const scripts = createScripts(
    async (url) => (urls.push(url), catfishing.content),
    async (url) => {
      urls.push(url);
      const rows = url.includes("/popularity") ? trending : best;
      if (!rows) throw new ScriptError("down");
      return `<table><tr><th>Name</th></tr>${rows.join("")}</table>`;
    },
  );
  return { scripts, urls };
}

test("popular are 3 trending and 2 best scripts, none twice", async () => {
  const { scripts, urls } = setupPopular(
    [row(1, "It&#x27;s (one)"), row(2, "B"), row(3, "C"), row(4, "D")],
    [row(2, "B"), row(5, "E"), row(6, "F"), row(7, "G")],
  );
  const list = await scripts.popular("Full");
  assert.deepEqual(
    list.map(({ script }) => script),
    ["1", "2", "3", "5", "6"],
  );
  assert.equal(list[0].name, "It's (one)");
  assert.equal(list[0].author, "Ann & Bo");
  assert.equal(list[0].version, "1.0.0");
  assert.ok(urls.every((url) => url.includes("script_type=Full")));
  await scripts.popular("Full");
  assert.equal(urls.length, 2, "the second time comes from memory");
  await assert.rejects(scripts.popular("Full&x=1"), ScriptError);
});

test("popular scripts survive one missing page, but not two", async () => {
  const one = setupPopular(null, [row(5, "E")]);
  assert.equal((await one.scripts.popular("Full")).length, 1);
  await one.scripts.popular("Full");
  assert.equal(one.urls.length, 4, "an incomplete list is not kept");
  const none = setupPopular(null, null);
  await assert.rejects(none.scripts.popular("Teensyville"), ScriptError);
});

test("a version of a script is loaded by its address", async () => {
  const { scripts, urls } = setupPopular([], []);
  const script = await scripts.loadVersion("3", "11.1.10");
  assert.equal(urls[0], "https://www.botcscripts.com/script/3/11.1.10/download");
  assert.equal(script.name, "Catfishing");
  await assert.rejects(scripts.loadVersion("3", "../x"), ScriptError);
  await assert.rejects(scripts.loadVersion("3/4", "1.0"), ScriptError);
  assert.equal(urls.length, 1);
});
