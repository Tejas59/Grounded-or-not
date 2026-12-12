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

## The decision I'd defend hardest

**MongoDB is the source of truth. Pinecone is only a search index, and the server validates every citation.**

- Pinecone stores no document text, only IDs, `documentId`, `versionId` and page numbers.
- Every Pinecone hit is rechecked in MongoDB: it must belong to the signed-in user and the document's active version.
- The model only picks labels for the evidence it was given. The server rejects any other label, and builds the document, version and page shown in a citation from MongoDB.

This one rule covers the hardest parts of the brief:

- **No invented citations.** Without valid evidence, the answer says there isn't enough evidence.
- **Privacy.** A wrong Pinecone filter can't leak another user's text.
- **Versions.** Leftover vectors from an old version can't reach an answer.
- **Deletion.** A deleted document leaves answers at once, even if vector cleanup is slow, and old answers that cited it are redacted.

## What AI got wrong

- **Chunking.** AI assumed a 2,000-character chunk would fit within Pinecone's default 512-token budget. Table and part-number samples showed how easily that estimate breaks, so we reduced the chunk size to 1,200 characters and set the sparse model's input limit to 2,048 tokens.
- **PDF tables.** The first loader flattened column gaps, and splitting the text could leave rows without their headers. We switched to a layout-aware loader and repeated the headers in each table chunk. Testing on a real PDF also caught bullet lists being mistaken for tables.
- **Login tokens.** The first auth flow put the JWT in `localStorage`, where page scripts could read it. We caught this during review and moved the token to an `HttpOnly` cookie. The browser sends it with API requests, and the frontend only tracks the user's sign-in state.
