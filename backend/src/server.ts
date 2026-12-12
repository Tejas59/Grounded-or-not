import { env } from "./config/env";
import { connectMongo } from "./db/mongo";
import { createApp } from "./app";

async function main() {
  await connectMongo();
  createApp().listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((err) => {
  console.error("Failed to start:", err);
  process.exit(1);
});
