// Creates the Express app: middleware first, then the routes under /api, then the
// not-found and error handlers (BE 31-34, 48-49). server.ts starts it; tests use it directly.

import express from "express";
import { systemClock, type Clock } from "./clock.ts";
import type { Config } from "./config.ts";
import type { Db } from "./database.ts";
import { checkOrigin, errorHandler, loadViewer, notFound, requestLogger } from "./middleware.ts";
import { adminRoutes } from "./routes/admin.ts";
import { authRoutes } from "./routes/auth.ts";
import { communityRoutes } from "./routes/community.ts";
import { courseRoutes } from "./routes/courses.ts";
import { devRoutes } from "./routes/dev.ts";
import { moderationRoutes } from "./routes/moderation.ts";
import { noteRoutes } from "./routes/notes.ts";
import { publicRoutes } from "./routes/public.ts";
import { qaRoutes } from "./routes/qa.ts";

export function createApp(config: Config, db: Db, clock: Clock = systemClock): express.Express {
  const app = express();

  if (config.environment !== "test") {
    app.use(requestLogger);
  }
  // JSON bodies only. The one route that accepts a file reads it itself (routes/notes.ts).
  app.use(express.json({ limit: "100kb" }));
  app.use(checkOrigin(config));
  app.use("/api", loadViewer(db));

  app.use("/api", publicRoutes(config, db));
  app.use("/api/auth", authRoutes(config, db));
  app.use("/api/courses", courseRoutes(db, clock));
  app.use("/api", noteRoutes(config, db, clock));
  app.use("/api", qaRoutes(db, clock));
  app.use("/api", communityRoutes(db, clock));
  app.use("/api", moderationRoutes(db, clock));
  app.use("/api/admin", adminRoutes(db, clock));
  if (config.devTools) {
    app.use("/api/dev", devRoutes(db));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
