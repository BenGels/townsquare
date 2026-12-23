// Phones and small tablets, where nothing fits next to a seat.
import { reactive } from "vue";

const query = window.matchMedia("(max-width: 900px), (max-height: 500px)");

export const smallScreen = reactive({ matches: query.matches });

query.addEventListener("change", ({ matches }) => {
  smallScreen.matches = matches;
});
