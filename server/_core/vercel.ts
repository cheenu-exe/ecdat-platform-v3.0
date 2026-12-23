import type { IncomingMessage, ServerResponse } from "node:http";
import express, { type Request, type Response, type NextFunction } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { ENV } from "./env";

// Vercel invokes this app per request; do not bind a listening port.
const app = express();
app.disable("x-powered-by");
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext: opts => {
      // Public preview queries do not require legacy Manus credentials.
      // Never grant access to protected procedures without a verified user.
      if (!ENV.cookieSecret || !ENV.appId || !ENV.oAuthServerUrl) {
        return { req: opts.req, res: opts.res, user: null };
      }
      return createContext(opts);
    },
  }),
);

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Normalize both original URLs and Vercel's rewritten function URL.
  // Preserve tRPC batch and input query parameters exactly in meaning.
  const url = new URL(req.url || "/", "http://localhost");
  const prefix = "/api/trpc/";
  let procedure: string;
  try {
    procedure = url.pathname.startsWith(prefix)
      ? decodeURIComponent(url.pathname.slice(prefix.length))
      : url.searchParams.get("__ecdat_procedure") || "";
  } catch {
    procedure = "";
  }
  if (!/^[A-Za-z_][A-Za-z0-9_.]*(,[A-Za-z_][A-Za-z0-9_.]*)*$/.test(procedure)) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Unknown tRPC procedure" }));
    return;
  }
  url.searchParams.delete("__ecdat_procedure");
  const query = url.searchParams.toString();
  req.url = prefix + procedure + (query ? "?" + query : "");
  return app(req, res);
}
