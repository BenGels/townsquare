// Pictures, background videos and scripts may come from any address, because
// the users enter them. Code only ever comes from this server.
const POLICY = {
  "default-src": "'self'",
  "script-src": "'self'",
  "style-src": "'self' 'unsafe-inline'", // the icons add their own styles
  "font-src": "'self' data:",
  "img-src": "'self' data: blob: https: http:",
  "media-src": "'self' data: blob: https: http:",
  "object-src": "'none'",
  "base-uri": "'none'",
  "form-action": "'self'",
  "frame-ancestors": "'none'"
};

/** Headers that tell the browser what the page may do, for every response. */
module.exports = function setSecurityHeaders(req, res) {
  // older browsers don't count WebSockets of the same server as 'self'
  const host = String(req.headers.host || "");
  const sockets = /^[\w.:[\]-]+$/.test(host) ? ` ws://${host} wss://${host}` : "";
  const policy = { ...POLICY, "connect-src": `'self' https:${sockets}` };
  res.setHeader(
    "Content-Security-Policy",
    Object.entries(policy)
      .map(([name, value]) => `${name} ${value}`)
      .join("; ")
  );
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(self), microphone=(self), display-capture=(), geolocation=(), payment=(), usb=()"
  );
  if (req.socket.encrypted || req.headers["x-forwarded-proto"] === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  }
};
