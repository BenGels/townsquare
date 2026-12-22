// Fetches name, ability and night texts of our characters in another language
// from translation.botc.app, with the key of your own account there:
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

async function fetchUnits(language, property, key) {
  const units = [];
  const query = new URLSearchParams({
    q: `key:r"^roles\\.[a-z0-9_]+\\.${property}$"`,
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
    if (!res.ok) throw new Error(`${property}: status ${res.status}`);
    const page = await res.json();
    units.push(...page.results);
    url = page.next;
    // never send the key to another site
    if (url && new URL(url).origin !== new URL(URL_BASE).origin) break;
    await wait(500);
  }
  return units;
}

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
    for (const { context, target: texts, state } of await fetchUnits(
      language,
      property,
      key,
    )) {
      const id = context.split(".")[1].replace(/[^a-z0-9]/g, "");
      const text = clean((texts || [])[0] || "");
      if (!ids.has(id) || !text || state < TRANSLATED) continue;
      (roles[id] = roles[id] || {})[target] = text;
    }
  }
  const missing = [...ids].filter((id) => !roles[id] || !roles[id].name);
  if (missing.length === ids.size) throw new Error("No texts were found.");
  const file = path.join(SOURCE, "i18n", `${language}.game.json`);
  fs.writeFileSync(file, JSON.stringify({ roles }, null, 1) + "\n");
  console.log(`${Object.keys(roles).length} characters in ${file}`);
  if (missing.length) console.log(`Without a name: ${missing.join(", ")}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
