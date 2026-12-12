/**
 * One-time setup: creates the dense and sparse indexes if they don't exist,
 * then checks the dense dimension matches EMBEDDING_DIMENSIONS.
 * Run: npm run pinecone:setup   (safe to re-run)
 * Namespaces are not created here: each user's namespace appears on their first upsert.
 */
import { Pinecone } from "@pinecone-database/pinecone";
import { env } from "../config/env";

async function main() {
  if (!env.PINECONE_API_KEY) throw new Error("Set PINECONE_API_KEY in backend/.env first");
  const pc = new Pinecone({ apiKey: env.PINECONE_API_KEY });
  const spec = { serverless: { cloud: env.PINECONE_CLOUD, region: env.PINECONE_REGION } };

  console.log(`Dense index "${env.PINECONE_DENSE_INDEX}" (cosine, ${env.EMBEDDING_DIMENSIONS} dims)...`);
  await pc.indexes.create({
    name: env.PINECONE_DENSE_INDEX,
    vectorType: "dense",
    dimension: env.EMBEDDING_DIMENSIONS,
    metric: "cosine",
    spec,
    suppressConflicts: true,
    waitUntilReady: true,
  });

  const dense = await pc.indexes.describe(env.PINECONE_DENSE_INDEX);
  const dims = (dense as { dimension?: number }).dimension;
  if (dims !== undefined && dims !== env.EMBEDDING_DIMENSIONS) {
    throw new Error(
      `"${env.PINECONE_DENSE_INDEX}" has dimension ${dims} but EMBEDDING_DIMENSIONS=${env.EMBEDDING_DIMENSIONS}. ` +
        "An index's dimension can't change: delete it or use a new name.",
    );
  }

  if (env.HYBRID_SEARCH) {
    console.log(`Sparse index "${env.PINECONE_SPARSE_INDEX}" (dotproduct)...`);
    await pc.indexes.create({
      name: env.PINECONE_SPARSE_INDEX,
      vectorType: "sparse",
      metric: "dotproduct",
      spec,
      suppressConflicts: true,
      waitUntilReady: true,
    });
  } else {
    console.log("HYBRID_SEARCH=false: skipping the sparse index.");
  }

  console.log("Pinecone is ready.");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
