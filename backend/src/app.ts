import express from "express";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middleware/errors";
import { authRouter } from "./modules/auth/auth.routes";
import { documentsRouter } from "./modules/documents/documents.routes";
import { chatRouter } from "./modules/chat/chat.routes";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1); // Render sits behind a proxy (needed for rate limiting)
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 });
  });

  app.use("/auth", authRouter);
  app.use("/documents", documentsRouter);
  app.use("/chat", chatRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
