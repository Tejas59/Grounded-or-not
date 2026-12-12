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
- **Tables:** the PDF loader keeps column gaps, so tables are detected and indexed as Markdown chunks that repeat the header and title, keep rows whole, and carry the header onto the next page. Large tables also get an overview chunk (row count, values by category). Scanned tables (no OCR) and merged-cell layouts fall back to plain text.
- **New versions:** `POST /documents/:id/versions` indexes the new file while the old version keeps answering. It switches the active version atomically once indexing succeeds, then deletes the old version's chunks and vectors (the version record stays, marked `SUPERSEDED`). If the new file fails, the old version stays active.
- **Deletion:** `DELETE /documents/:id` hides the document at once (`DELETING`), deletes its vectors by id from both indexes, deletes its chunks, versions and document row from MongoDB, and redacts chat answers that cited it. If cleanup fails part-way, a sweeper retries it. Deleting a chat removes its messages from MongoDB; Pinecone holds no chat data.
- **Scaling note:** namespaces are counted per index (100 on the Starter plan, up to 1M on Enterprise). Beyond that, store a shard id on each user and route them to one of several index pairs.

## What AI got wrong

- **Chunking.** AI assumed a 2,000-character chunk would fit within Pinecone's default 512-token budget. Table and part-number samples showed how easily that estimate breaks, so we reduced the chunk size to 1,200 characters and set the sparse model's input limit to 2,048 tokens.
- **PDF tables.** The first loader flattened column gaps, and splitting the text could leave rows without their headers. We switched to a layout-aware loader and repeated the headers in each table chunk. Testing on a real PDF also caught bullet lists being mistaken for tables.
- **Login tokens.** The first auth flow put the JWT in `localStorage`, where page scripts could read it. We caught this during review and moved the token to an `HttpOnly` cookie. The browser sends it with API requests, and the frontend only tracks the user's sign-in state.

## Deployment

- **Render:** Build `npm ci && npm run build`, start `npm start`, Root Directory `backend`. Set env vars from `backend/.env.example`. Set `CORS_ORIGINS` to the Vercel URL.
- **Vercel:** Root Directory `frontend`. Set `API_URL` to the Render URL (server-only; Next.js forwards `/api/*` there).
- Auth uses an httpOnly session cookie. The browser only calls `/api/*` on the Vercel domain and Next.js proxies it to Render, so the cookie is first-party. Set `NODE_ENV=production` on Render so the cookie is `Secure`.
