Provider adapters (one file per provider). Keep SDK specifics inside these files so the rest
of the app depends only on the interfaces in `modules/rag/types.ts`.

- `pdf.ts` – page-by-page text extraction (unpdf, 1-based page numbers, page and size limits)
- `gemini.ts` – `DenseEmbedder` (pass `outputDimensionality: EMBEDDING_DIMENSIONS`) (done); JSON answers — TODO
- `pinecone.ts` – dense + sparse indexes, namespace = userId:
  - `upsertChunks(userId, chunks, denseVectors)` – dense upsert + hosted sparse embedding/upsert
  - `queryDense` / `querySparse` – filtered by `versionId ∈ activeVersionIds`
  - `deleteChunks(userId, ids)` – both indexes, ids taken from Mongo
  - `deleteUserVectors(userId)` – drops the user's namespace in both indexes

Retrieval: `modules/rag/hybrid-retriever.ts` queries both indexes in parallel (40 candidates
each), fuses them with RRF (`rrf.ts`), and falls back to dense-only if the sparse side fails.
Set `HYBRID_SEARCH=false` to run dense-only.
