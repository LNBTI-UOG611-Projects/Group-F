// A small rate limiter (no extra package needed).
// It counts requests per IP address in a time window. When an IP goes over the limit,
// it answers 429 "Too Many Requests" until the window ends.
// The counts live in server memory, so they reset when the server restarts.
export function rateLimit({ windowMs, max, message }) {
  const hits = new Map(); // ip -> { count, resetAt }

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";

    // Start a new window for this IP if it has none or the old one ended
    let entry = hits.get(ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(ip, entry);
    }
    entry.count += 1;

    // Remove finished windows now and then, so the map doesn't keep growing
    if (hits.size > 1000) {
      for (const [key, value] of hits) {
        if (value.resetAt <= now) hits.delete(key);
      }
    }

    if (entry.count > max) {
      const secondsLeft = Math.ceil((entry.resetAt - now) / 1000);
      res.set("Retry-After", String(secondsLeft));
      return res.status(429).json({ success: false, message, data: null });
    }

    next();
  };
}
