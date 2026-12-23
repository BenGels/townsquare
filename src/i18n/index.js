// Languages of the interface and of the game texts. English is the language
// of the source and of everything that is stored or sent to others, it is only
// translated when it is shown. So everybody in a session can use their own.
import { reactive } from "vue";
import de from "./de.json";
import rolesJSON from "../roles.json";

// official texts of the characters and jinxes, not part of the source: they are fetched
// with scripts/fetchTranslation.js and may be missing
const games = import.meta.glob("./*.game.json", {
  eager: true,
  import: "default",
});
const gameIn = (id) => games[`./${id}.game.json`] || {};

export const LANGUAGES = [
  { id: "en", name: "English" },
  { id: "de", name: "Deutsch", texts: de, ...gameIn("de") },
];

const KEY = "language";
const find = (id) => LANGUAGES.find((language) => language.id === id);

const preferred = () => {
  const saved = localStorage.getItem(KEY);
  if (find(saved)) return saved;
  const wanted = (navigator.languages || [navigator.language || ""])
    .map((language) => language.slice(0, 2).toLowerCase())
    .find(find);
  return wanted || "en";
};

const state = reactive({ language: preferred() });

const current = () => find(state.language);
document.documentElement.lang = state.language;

export const getLanguage = () => state.language;

export const setLanguage = (id) => {
  if (!find(id)) return;
  state.language = id;
  document.documentElement.lang = id;
  localStorage.setItem(KEY, id);
};

// texts of the server that contain a value, like {name} in the dictionary
const patterns = new Map();
const patternsOf = (texts) => {
  if (!patterns.has(texts)) {
    const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    patterns.set(
      texts,
      Object.keys(texts)
        .filter((key) => /\{\w+\}/.test(key))
        .map((key) => ({
          key,
          names: key.match(/\{\w+\}/g).map((name) => name.slice(1, -1)),
          regex: new RegExp(
            `^${key.split(/\{\w+\}/).map(escape).join("(.+)")}$`,
          ),
        })),
    );
  }
  return patterns.get(texts);
};

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

// a translation may name characters by their ID, like {organgrinder}
const roleNames = new Map(rolesJSON.map(({ id, name }) => [id, name]));

const fill = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (all, name) =>
    has(values, name)
      ? values[name]
      : roleNames.has(name)
      ? tRole({ id: name, name: roleNames.get(name) })
      : all,
  );

/** An English text in the chosen language, with {name} replaced by a value. */
export const t = (text, values) => {
  const { texts } = current();
  if (!text || !texts) return fill(text || "", values);
  return fill(has(texts, text) ? texts[text] : text, values);
};

/** A finished message of the server, which may already contain a value. */
export const tMessage = (text) => {
  const { texts } = current();
  if (!text || !texts || has(texts, text)) return t(text);
  for (const { key, names, regex } of patternsOf(texts)) {
    const match = regex.exec(text);
    if (!match) continue;
    const values = {};
    names.forEach((name, index) => (values[name] = match[index + 1]));
    return t(key, values);
  }
  return text;
};

/**
 * A text of a character: name, ability, firstNightReminder or
 * otherNightReminder. Characters written for a script stay as they are.
 */
export const tRole = (role, property = "name") => {
  if (!role) return "";
  const { roles } = current();
  const own = role[property] || "";
  if (!roles || role.isCustom || !own) return own;
  const translated = roles[role.id];
  return (translated && translated[property]) || t(own);
};

/** The rule for two characters that are jinxed, whatever their order is. */
export const tJinx = (first, second, reason) => {
  const { jinxes = {} } = current();
  return jinxes[[first.id, second.id].sort().join("-")] || t(reason);
};

/** The text on a reminder token, own notes stay as they are. */
export const tReminder = ({ role, name }) =>
  role === "custom" ? name : t(name);

/** Makes the functions available in every template, for app.use(). */
export default (app) =>
  Object.assign(app.config.globalProperties, {
    $t: t,
    $tMessage: tMessage,
    $tRole: tRole,
    $tJinx: tJinx,
    $tReminder: tReminder,
  });
