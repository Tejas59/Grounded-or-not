import "dotenv/config";
import { z } from "zod";

const indexName = z
  .string()
  .regex(/^[a-z0-9-]+$/, "Pinecone index names allow only lowercase letters, digits and hyphens");

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),

  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),

  // Optional until the ingestion/RAG slices are built.
  PINECONE_API_KEY: z.string().optional(),
  PINECONE_DENSE_INDEX: indexName.default("docuchat-dense"),
  PINECONE_SPARSE_INDEX: indexName.default("docuchat-sparse"),
  PINECONE_CLOUD: z.string().default("aws"),
  PINECONE_REGION: z.string().default("us-east-1"),
  PINECONE_SPARSE_MODEL: z.string().default("pinecone-sparse-english-v0"),
  // "false" turns off the sparse index (dense-only retrieval).
  HYBRID_SEARCH: z.enum(["true", "false"]).default("true").transform((v) => v === "true"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_CHAT_MODEL: z.string().default("gemini-2.5-flash"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  EMBEDDING_DIMENSIONS: z.coerce.number().default(768),

  MAX_UPLOAD_MB: z.coerce.number().default(15),
  MAX_PDF_PAGES: z.coerce.number().int().positive().default(300),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",").map((o) => o.trim()),
};
