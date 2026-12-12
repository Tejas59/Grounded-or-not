import { Pinecone } from "@pinecone-database/pinecone";
import { env } from "../config/env";

const main = async () => {
  if (!env.PINECONE_API_KEY) {
    console.error("Set PINECONE_API_KEY in backend/.env first");
    process.exitCode = 1;
    return;
  }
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
    console.error(
      `"${env.PINECONE_DENSE_INDEX}" has dimension ${dims} but EMBEDDING_DIMENSIONS=${env.EMBEDDING_DIMENSIONS}. ` +
        "An index's dimension can't change: delete it or use a new name.",
    );
    process.exitCode = 1;
    return;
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
};

main().catch(() => {
  console.error("Pinecone setup failed. Check the API key, region, and index settings.");
  process.exitCode = 1;
});
