// Fetches name, ability and night texts of our characters and the texts of
// their jinxes in another language from translation.botc.app, with the key of your own account there:
//
//   echo "TRANSLATION_API_KEY=…" > .env
//   npm run translation -- de
//
// The texts belong to The Pandemonium Institute, so the result
// (src/i18n/<language>.game.json) is ignored by git. Without it the
// characters stay in English.
const fs = require("node:fs");
const path = require("node:path");

const SOURCE = path.join(__dirname, "..", "src");
const URL_BASE =
  "https://translation.botc.app/api/translations/botc-app/game-content";
const PROPERTIES = {
  name: "name",
  ability: "ability",
  first: "firstNightReminder",
  other: "otherNightReminder",
};
const TRANSLATED = 20; // state of a finished translation, 30 is approved

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// *BOLD* and the :reminder: icon are only known to the official app
const clean = (text) =>
  text
    .replace(/:reminder:(\s*(or|oder)\s*(?=:reminder:))?/g, "")
    // an ending outside of the bold text: *SCHERGE*n
    .replace(/\*([^*\n]+)\*(\p{Ll}*)/gu, (all, bold, end) =>
      bold === bold.toLowerCase() ? bold + end : bold + end.toUpperCase(),
    )
    .replace(/\s+/g, " ")
    .trim();

async function fetchUnits(language, pattern, key) {
  const units = [];
  const query = new URLSearchParams({
    q: `key:r"${pattern}"`,
    page_size: "100",
  });
  let url = `${URL_BASE}/${language}/units/?${query}`;
  while (url) {
    const res = await fetch(url, {
      headers: {
        Authorization: `Token ${key}`,
        "User-Agent": "townsquare translation import",
      },
    });
    if (!res.ok) throw new Error(`${pattern}: status ${res.status}`);
    const page = await res.json();
    units.push(...page.results);
    url = page.next;
    // never send the key to another site
    if (url && new URL(url).origin !== new URL(URL_BASE).origin) break;
    await wait(500);
  }
  return units;
}

const toId = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const textOf = ({ target, state }) =>
  state < TRANSLATED ? "" : clean((target || [])[0] || "");

async function main() {
  const language = process.argv[2] || "de";
  if (!/^[a-z]{2,3}(_[A-Za-z]+)?$/.test(language)) {
    throw new Error("Unknown language.");
  }
  const key = process.env.TRANSLATION_API_KEY;
  if (!key) throw new Error("TRANSLATION_API_KEY is missing in .env");
  const read = (name) =>
    JSON.parse(fs.readFileSync(path.join(SOURCE, name), "utf8"));
  const ids = new Set(
    [...read("roles.json"), ...read("fabled.json")].map(({ id }) => id),
  );
  const roles = {};
  for (const [property, target] of Object.entries(PROPERTIES)) {
    const pattern = `^roles\\.[a-z0-9_]+\\.${property}$`;
    for (const unit of await fetchUnits(language, pattern, key)) {
      const id = toId(unit.context.split(".")[1]);
      const text = textOf(unit);
      if (!ids.has(id) || !text) continue;
      (roles[id] = roles[id] || {})[target] = text;
    }
  }
  // jinxes.alchemist-boffin, in our file the order may be the other way round
  const pairs = new Set(
    read("hatred.json").flatMap(({ id, hatred }) =>
      hatred.map((other) => [toId(id), toId(other.id)].sort().join("-")),
    ),
  );
  const jinxes = {};
  for (const unit of await fetchUnits(language, "^jinxes\\.", key)) {
    const pair = unit.context.split(".")[1].split("-").map(toId).sort();
    const text = textOf(unit);
    if (pairs.has(pair.join("-")) && text) jinxes[pair.join("-")] = text;
  }
  const missing = [...ids].filter((id) => !roles[id] || !roles[id].name);
  if (missing.length === ids.size) throw new Error("No texts were found.");
  const file = path.join(SOURCE, "i18n", `${language}.game.json`);
  fs.writeFileSync(file, JSON.stringify({ roles, jinxes }, null, 1) + "\n");
  console.log(`${Object.keys(roles).length} characters in ${file}`);
  console.log(`${Object.keys(jinxes).length} of ${pairs.size} jinxes`);
  if (missing.length) console.log(`Without a name: ${missing.join(", ")}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
