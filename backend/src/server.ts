import { env } from "./config/env";
import { connectMongo } from "./db/mongo";
import { createApp } from "./app";
import { startIngestionSweeper } from "./modules/documents/ingestion.service";

const main = async () => {
  await connectMongo();
  startIngestionSweeper();
  createApp().listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });
};

main().catch(() => {
  console.error("API startup failed. Check the MongoDB connection and server configuration.");
  process.exit(1);
});
