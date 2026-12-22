// Search and load scripts on botcscripts.com. The site does not allow pages of
// other sites to ask directly, so the server asks for the browser.
const SITE = "https://www.botcscripts.com";
const BASE = `${SITE}/api/scripts/`;
const MAX_RESULTS = 25;
const TIMEOUT = 10000;
const POPULAR_DURATION = 24 * 60 * 60 * 1000;
const TYPES = ["Full", "Teensyville"];

class ScriptError extends Error {}

/**
 * @param fetchJSON function(url) => parsed JSON, replaceable for tests
 * @param fetchText function(url) => text of a page, replaceable for tests
 */
function createScripts(
  fetchJSON = defaultFetchJSON,
  fetchText = defaultFetchText,
) {
  const popular = new Map(); // type => { time, scripts }

  return {
    /**
     * The 3 scripts that currently gain the most likes and the 2 with the most
     * likes of all time. The API has no list of the first, so the pages are read.
     */
    async popular(type) {
      if (!TYPES.includes(type)) throw new ScriptError("Unknown script type.");
      const cached = popular.get(type);
      if (cached && Date.now() - cached.time < POPULAR_DURATION) {
        return cached.scripts;
      }
      const pages = await Promise.allSettled([
        fetchText(`${SITE}/popularity?script_type=${type}`),
        fetchText(`${SITE}/?sort=score&script_type=${type}`),
      ]);
      const [trending, best] = pages.map(({ value }) =>
        parseTable(value).filter((script) => script.type === type),
      );
      const scripts = trending.slice(0, 3);
      // a script on both lists is only shown once, the next one moves up
      scripts.push(
        ...best
          .filter(({ url }) => !scripts.some((script) => script.url === url))
          .slice(0, 2),
      );
      if (trending.length && best.length) {
        popular.set(type, { time: Date.now(), scripts });
      } else if (cached) {
        return cached.scripts;
      } else if (!scripts.length) {
        throw new ScriptError("botcscripts.com can't be reached right now.");
      }
      return scripts;
    },
    /** The JSON of one version of a script, by the numbers in its address. */
    async loadVersion(script, version) {
      if (
        !/^[0-9]{1,9}$/.test(String(script)) ||
        !/^[0-9]{1,6}(\.[0-9]{1,6}){0,5}$/.test(String(version))
      ) {
        throw new ScriptError("Unknown script.");
      }
      const content = await fetchJSON(
        `${SITE}/script/${script}/${version}/download`,
      );
      if (!Array.isArray(content)) {
        throw new ScriptError("This script could not be loaded.");
      }
      const meta = content.find(isMeta) || {};
      return { name: String(meta.name || ""), content };
    },
    /** Scripts whose name or author matches, best matches first. */
    async search(query) {
      const text = typeof query === "string" ? query.trim() : "";
      if (text.length < 2 || text.length > 100) {
        throw new ScriptError("Please enter 2 to 100 characters.");
      }
      const data = await fetchJSON(
        `${BASE}?format=json&search=${encodeURIComponent(text)}`,
      );
      const results = Array.isArray(data && data.results) ? data.results : [];
      return results.slice(0, MAX_RESULTS).map((script) => ({
        id: script.pk,
        // the page on botcscripts.com
        url: /^[0-9]+$/.test(String(script.script_id))
          ? `https://www.botcscripts.com/script/${script.script_id}/` +
            encodeURIComponent(String(script.version || ""))
          : "",
        name: String(script.name || ""),
        author: String(script.author || ""),
        version: String(script.version || ""),
        type: String(script.script_type || ""),
        characters: Array.isArray(script.content)
          ? script.content.filter((item) => !isMeta(item)).length
          : 0,
      }));
    },
    /** The JSON of one script, as the script tool would export it. */
    async load(id) {
      if (!/^[0-9]{1,9}$/.test(String(id))) {
        throw new ScriptError("Unknown script.");
      }
      const script = await fetchJSON(`${BASE}${id}/?format=json`);
      if (!script || !Array.isArray(script.content)) {
        throw new ScriptError("This script could not be loaded.");
      }
      return { name: String(script.name || ""), content: script.content };
    },
  };
}

const isMeta = (item) => item && typeof item === "object" && item.id === "_meta";

/** The scripts in the table of a page: name (version), author, type, … */
function parseTable(html) {
  const scripts = [];
  for (const [, row] of String(html || "").matchAll(
    /<tr[^>]*>([\s\S]*?)<\/tr>/g,
  )) {
    const link = row.match(/href="\/script\/([0-9]+)\/([0-9.]+)"/);
    if (!link) continue;
    const [name, author, type] = [
      ...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g),
    ].map(([, cell]) => toText(cell));
    const [, script, version] = link;
    const suffix = ` (${version})`;
    scripts.push({
      script,
      version,
      url: `${SITE}/script/${script}/${version}`,
      name: name.endsWith(suffix) ? name.slice(0, -suffix.length) : name,
      author: author || "",
      type: type || "",
    });
  }
  return scripts;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };

const toText = (html) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#x([0-9a-f]{1,5})|#([0-9]{1,6})|([a-z]+));/gi, (all, hex, dec, name) =>
      name
        ? ENTITIES[name] || all
        : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)),
    )
    .replace(/\s+/g, " ")
    .trim();

const defaultFetchJSON = async (url) =>
  (await request(url, "application/json")).json();
const defaultFetchText = async (url) => (await request(url, "text/html")).text();

async function request(url, accept) {
  let res;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "townsquare script search", Accept: accept },
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (e) {
    throw new ScriptError("botcscripts.com can't be reached right now.");
  }
  if (res.status === 404) throw new ScriptError("Unknown script.");
  if (!res.ok) {
    throw new ScriptError("botcscripts.com can't be reached right now.");
  }
  return res;
}

module.exports = { createScripts, ScriptError };
