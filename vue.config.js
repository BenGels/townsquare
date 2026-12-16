module.exports = {
  // if the app is supposed to run on Github Pages in a subfolder, use the following config:
  // publicPath: process.env.NODE_ENV === "production" ? "/townsquare/" : "/"
  publicPath: process.env.NODE_ENV === "production" ? "/" : "/",
  devServer: {
    // accounts API of the local server, see server/README.md
    proxy: { "^/api/": { target: "http://localhost:8081" } }
  }
};
