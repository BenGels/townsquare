// Search and load scripts on botcscripts.com. The site does not allow pages of
// other sites to ask directly, so the server asks for the browser.
const BASE = "https://www.botcscripts.com/api/scripts/";
const MAX_RESULTS = 25;
const TIMEOUT = 10000;

class ScriptError extends Error {}

/**
 * @param fetchJSON function(url) => parsed JSON, replaceable for tests
 */
function createScripts(fetchJSON = defaultFetchJSON) {
  return {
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

async function defaultFetchJSON(url) {
  let res;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "townsquare script search", Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (e) {
    throw new ScriptError("botcscripts.com can't be reached right now.");
  }
  if (res.status === 404) throw new ScriptError("Unknown script.");
  if (!res.ok) {
    throw new ScriptError("botcscripts.com can't be reached right now.");
  }
  return res.json();
}

module.exports = { createScripts, ScriptError };
