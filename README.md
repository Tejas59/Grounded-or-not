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
