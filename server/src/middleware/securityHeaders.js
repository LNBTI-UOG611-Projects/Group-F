// Safe security headers for every API reply (no extra package needed).
// They tell the browser what it must NOT do with our replies:
//  - X-Content-Type-Options: do not guess the file type (stops "sniffing" attacks)
//  - X-Frame-Options + CSP frame-ancestors: no other website may show our API in a frame
//  - Referrer-Policy: do not send our address to other websites
//  - Permissions-Policy: camera, microphone and location are never needed by the API
//  - Cache-Control: no-store: private data (customers, quotations) is not kept in
//    browser or proxy caches, so it cannot be read later on a shared computer
//  - Strict-Transport-Security: only when the request came over HTTPS
// The website (web/) is a separate app; its host adds its own headers (see claude/ci-and-security.md).
export function securityHeaders(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Cache-Control": "no-store",
  });

  const overHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
  if (overHttps) {
    res.set("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }

  next();
}
