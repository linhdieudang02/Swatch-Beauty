import type { IncomingMessage, RequestListener, ServerResponse } from "node:http";

// Keep the existing Express middleware and authorization checks intact.
// Do not start a listener or seed a database on a serverless cold start.
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (!process.env.DATABASE_URL || !process.env.CLERK_SECRET_KEY || !process.env.CLERK_PUBLISHABLE_KEY) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ error: "Service configuration incomplete" }));
    return;
  }
  let app: RequestListener;
  try {
    const { default: loadedApp } = await import("../../api-server/src/app.js");
    if (typeof loadedApp !== "function") throw new TypeError("Invalid API application");
    app = loadedApp as unknown as RequestListener;
  } catch (error) {
    console.error("API initialization failed", error instanceof Error ? error.name : "UnknownError");
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ error: "Service temporarily unavailable" }));
    return;
  }
  return app(req, res);
}
