import { env } from "./config/env";
import { connectMongo } from "./db/mongo";
import { createApp } from "./app";
import { startDeletionSweeper } from "./modules/documents/deletion.service";
import { startIngestionSweeper } from "./modules/documents/ingestion.service";

const main = async () => {
  await connectMongo();
  startIngestionSweeper();
  startDeletionSweeper();
  createApp().listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });
};

main().catch(() => {
  console.error("API startup failed. Check the MongoDB connection and server configuration.");
  process.exit(1);
});
