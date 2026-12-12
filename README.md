# ViralLens: Chat With Your Documents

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
npm run dev             # http://localhost:4000  (GET /health)

# UI (second terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev             # http://localhost:3000
```

## Deployment

- **Render:** Build `npm ci && npm run build`, start `npm start`, Root Directory `backend`. Set env vars from `backend/.env.example`. Set `CORS_ORIGINS` to the Vercel URL.
- **Vercel:** Root Directory `frontend`. Set `NEXT_PUBLIC_API_URL` to the Render URL.
- Auth uses a JWT in the `Authorization` header (not cookies) because the UI and API are on different domains.

## Status

Scaffold only: auth (signup/login) is implemented. Upload, ingestion, chat/RAG, versioning and deletion are stubbed (`501`).
See [ViralLens_RAG_Architecture.md](ViralLens_RAG_Architecture.md) for the full design.
<!-- TODO before submission: architecture, trade-offs, deferred features, risks, AI setup, real AI mistake, demo link -->
