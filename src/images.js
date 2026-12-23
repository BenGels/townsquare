// Addresses of the pictures, by the name of the file.
const byName = (files) =>
  new Map(
    Object.entries(files).map(([path, url]) => [
      path.split("/").pop().replace(".png", ""),
      url,
    ]),
  );

const icons = byName(
  import.meta.glob("./assets/icons/*.png", { eager: true, import: "default" }),
);
const editions = byName(
  import.meta.glob("./assets/editions/*.png", {
    eager: true,
    import: "default",
  }),
);

/** The icon of a character or reminder, empty if there is none. */
export const iconUrl = (name) => icons.get(name) || "";

/** The logo of an official edition, empty if there is none. */
export const editionUrl = (id) => editions.get(id) || "";
