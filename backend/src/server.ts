import { env } from "./config/env";
import { connectMongo } from "./db/mongo";
import { createApp } from "./app";
import { startIngestionSweeper } from "./modules/documents/ingestion.service";

async function main() {
  await connectMongo();
  startIngestionSweeper();
  createApp().listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
