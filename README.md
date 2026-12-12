# DocuChat: Chat With Your Documents

Upload PDFs, ask questions, and get answers with page-level citations.

| Folder | Stack | Deploys to |
|---|---|---|
| [`frontend/`](frontend) | Next.js 16, React 19, TypeScript, Tailwind CSS 4 | Vercel (Root Directory = `frontend`) |
| [`backend/`](backend) | Express 5, TypeScript, Zod, Mongoose | Render web service (Root Directory = `backend`) |

## Local setup

```bash
# API
cd backend
cp .env.example .env    # fill in MONGODB_URI, JWT_SECRET, PINECONE_*, GEMINI_*
npm install
npm run pinecone:setup  # creates the dense + sparse indexes (safe to re-run)
npm run dev             # http://localhost:4000  (GET /health)

# UI (second terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev             # http://localhost:3000
```

## Vector search (Pinecone)

Two serverless indexes share the same chunk ids and the same per-user namespaces:

| Index | Type | Metric | Vectors from |
|---|---|---|---|
| `PINECONE_DENSE_INDEX` | dense, `EMBEDDING_DIMENSIONS` (768) | cosine | Gemini embeddings (meaning) |
| `PINECONE_SPARSE_INDEX` | sparse | dotproduct | `pinecone-sparse-english-v0` (exact keywords) |

- **Isolation:** namespace = `userId` in both indexes, so a query can only see that user's vectors. Every query is also filtered to the user's active `versionId`s, and chunk text is re-loaded from MongoDB scoped by `userId`.
- **Retrieval:** both indexes are queried in parallel (top 40 each) and merged with Reciprocal Rank Fusion. If sparse search fails, the answer uses dense results only. `HYBRID_SEARCH=false` turns sparse off.
- **Deletion:** chunk ids come from MongoDB and are deleted from both indexes. Deleting an account drops the user's namespace.
- **Scaling note:** namespaces are counted per index (100 on the Starter plan, up to 1M on Enterprise). Beyond that, store a shard id on each user and route them to one of several index pairs.

## Deployment

- **Render:** Build `npm ci && npm run build`, start `npm start`, Root Directory `backend`. Set env vars from `backend/.env.example`. Set `CORS_ORIGINS` to the Vercel URL.
- **Vercel:** Root Directory `frontend`. Set `NEXT_PUBLIC_API_URL` to the Render URL.
- Auth uses a JWT in the `Authorization` header (not cookies) because the UI and API are on different domains.

## Status

Implemented: auth, PDF upload + background ingestion (page-preserving chunks → Gemini dense + Pinecone sparse → per-user namespaces), library listing, and chat: hybrid retrieval → grounded Gemini answer → server-validated page citations (snapshotted on each message), with abstention when the documents don't cover the question. Stubbed (`501`): new document versions, document deletion.
See [RAG_Architecture.md](RAG_Architecture.md) for the full design.
<!-- TODO before submission: architecture, trade-offs, deferred features, risks, AI setup, real AI mistake, demo link -->
