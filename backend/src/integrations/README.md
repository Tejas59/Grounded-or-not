Provider adapters go here (one file per provider), added in later slices:

- `pdf.ts` – page-by-page text extraction (keep 1-based page numbers)
- `gemini.ts` – embeddings + structured (JSON) answer generation
- `pinecone.ts` – upsert / query / delete, namespace = userId, filter by versionId

Keep SDK specifics inside these files so the rest of the app depends only on
the interfaces in `modules/rag/types.ts`.
