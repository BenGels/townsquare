import { reactive } from "vue";

/** Whether a media query matches, kept up to date. */
const watchMedia = (media) => {
  const query = window.matchMedia(media);
  const state = reactive({ matches: query.matches });
  query.addEventListener("change", ({ matches }) => {
    state.matches = matches;
  });
  return state;
};

// Phones and small tablets, where nothing fits next to a seat.
export const smallScreen = watchMedia("(max-width: 900px), (max-height: 500px)");

// Fingers can't hover and need larger buttons. Some phones claim to hover.
export const touchScreen = watchMedia("(hover: none), (pointer: coarse)");
