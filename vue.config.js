module.exports = {
  // if the app is supposed to run on Github Pages in a subfolder, use the following config:
  // publicPath: process.env.NODE_ENV === "production" ? "/townsquare/" : "/"
  publicPath: process.env.NODE_ENV === "production" ? "/" : "/",
  configureWebpack: {
    // vue-loader imports something from every style, webpack 5.9x and later
    // complain that extracted styles export nothing
    ignoreWarnings: [/export 'default' \(imported as 'style\d+'\)/]
  },
  devServer: {
    // accounts API of the local server, see server/README.md
    proxy: { "^/api/": { target: "http://localhost:8081" } }
  }
};
