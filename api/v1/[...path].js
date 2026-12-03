const MAX_BODY_BYTES = 128 * 1024;
const ALLOWED_METHODS = new Set(["GET", "POST", "PUT", "DELETE", "OPTIONS"]);

module.exports = async function apiProxy(req, res) {
  if (!ALLOWED_METHODS.has(req.method || "")) {
    res.setHeader("Allow", "GET, POST, PUT, DELETE, OPTIONS");
    return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  }

  const incoming = new URL(req.url || "/", "https://vercel.internal");
  if (!incoming.pathname.startsWith("/api/v1/")) {
    return res.status(404).json({ error: "NOT_FOUND" });
  }

  let workerOrigin;
  try {
    workerOrigin = new URL(process.env.KAWKAB_WORKER_URL || "");
    if (workerOrigin.protocol !== "https:" || workerOrigin.username || workerOrigin.password ||
        workerOrigin.pathname !== "/" || workerOrigin.search || workerOrigin.hash) {
      throw new Error("Invalid worker origin");
    }
  } catch {
    return res.status(503).json({ error: "API_NOT_CONFIGURED" });
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, workerOrigin.origin);
  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "origin", "x-csrf-token"]) {
    const value = req.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }

  let body;
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          return res.status(413).json({ error: "BODY_TOO_LARGE" });
        }
        chunks.push(chunk);
      }
    } catch {
      return res.status(400).json({ error: "INVALID_BODY" });
    }
    body = Buffer.concat(chunks);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      body,
      redirect: "manual",
    });

    res.status(upstream.status);
    for (const [name, value] of upstream.headers) {
      const lower = name.toLowerCase();
      if (["connection", "content-encoding", "content-length", "keep-alive", "proxy-authenticate",
           "proxy-authorization", "set-cookie", "te", "trailer", "transfer-encoding", "upgrade"].includes(lower)) {
        continue;
      }
      res.setHeader(name, value);
    }

    const cookies = typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie")] : []);
    if (cookies.length) res.setHeader("Set-Cookie", cookies);

    const responseBody = Buffer.from(await upstream.arrayBuffer());
    return res.end(responseBody);
  } catch {
    return res.status(502).json({ error: "UPSTREAM_UNAVAILABLE" });
  }
};

module.exports.config = {
  api: { bodyParser: false },
};
