# DocuChat development guide

DocuChat is a private PDF workspace. Users create an account, upload PDFs, and ask questions about their documents. Answers cite supporting pages and say when the available evidence is insufficient. Use the source and package manifests for current behavior and [README.md](README.md) for setup and deployment.

## Current stack

| Area | What the project uses |
| --- | --- |
| Frontend | Next.js App Router, React, TypeScript, Tailwind CSS, and shadcn/ui components backed by Base UI |
| API | Node.js 22 or later, Express 5, TypeScript, and Zod. Multer handles PDF uploads. Authentication uses bcrypt password hashes and a signed JWT in an httpOnly session cookie; the frontend reaches the API through a Next.js `/api/*` rewrite. |
| Persistence | MongoDB with Mongoose stores users, documents, versions, canonical chunks, chat sessions, and messages. |
| PDF and AI | A LangChain document loader built on pdf.js (`LayoutPdfLoader`) loads PDF pages and marks table cell gaps. Tables become Markdown chunks with repeated headers; prose is split with RecursiveCharacterTextSplitter. LangChain connects to Gemini for embeddings, query rewriting, and structured answers. |
| Retrieval | The Pinecone SDK queries dense and optional sparse indexes. The app combines rankings with reciprocal rank fusion and verifies ownership and versions in MongoDB. |
| Tooling | Use npm and the separate lockfiles in `frontend/` and `backend/`. Backend development uses Nodemon with tsx. The README documents Vercel and Render deployment. |

## Where code belongs

| Path | Responsibility |
| --- | --- |
| `frontend/src/app/` | Next.js route entry points and layouts. `(auth)/` contains sign-in and signup. `(app)/` contains the document library and chat. |
| `frontend/src/components/chat/`, `frontend/src/components/documents/` | Feature components and their UI behavior |
| `frontend/src/components/ui/` | Shared primitives such as buttons, cards, and alerts. Reuse these when building feature screens. |
| `frontend/src/lib/` | API client, browser auth, hooks, and utilities. Keep network calls in `api.ts` and reuse existing document polling. |
| `frontend/src/types/` | Domain-specific API contracts and feature props, such as `chat.ts` and `chat-components.ts` |
| `backend/src/server.ts`, `backend/src/app.ts` | Process startup and Express application assembly |
| `backend/src/config/`, `backend/src/db/`, `backend/src/middleware/` | Typed environment configuration, MongoDB connection, authentication, and HTTP error handling |
| `backend/src/modules/auth/`, `backend/src/modules/documents/`, `backend/src/modules/chat/` | Feature routers, services, and Mongoose models. Document ingestion lives under `documents/`. |
| `backend/src/modules/rag/` | Page-aware chunking, hybrid retrieval, rank fusion, scope resolution, and answer grounding |
| `backend/src/integrations/`, `backend/src/scripts/` | Provider adapters and operational commands, including Pinecone index setup |
| `backend/src/types/` | Domain-specific contracts for API responses, ingestion, retrieval, and provider adapters |

## Document and chat rules

1. **Upload.** Authenticate before Multer reads the single `file` field. Keep upload and page limits in backend configuration and align the UI precheck. Validate the PDF signature and handle parser errors with a safe message. The API schedules indexing in-process and the UI polls while a document is processing.
2. **Index.** Preserve original one-based PDF page numbers, including when blank pages are skipped. Split text within page boundaries. Keep deterministic chunk IDs, store canonical text in MongoDB, and use the same IDs for both indexes. Match the dense index dimensions to the embedding output. Mark a version ready after its required indexing succeeds.
3. **Retrieve.** Derive ownership from the verified token. Search the user's namespace and selected active versions, then recheck owner and version when loading chunk text from MongoDB. Preserve ranking order after the database lookup. The current sparse-search fallback keeps dense results available.
4. **Answer.** Treat uploaded text as evidence and keep it outside system instructions. Validate structured model output and citation IDs. Build displayed citations from stored metadata and keep the citation snapshot with the message. Distinguish insufficient evidence from a provider failure.

### Scope and scale

- The current upload path keeps PDF bytes in memory and indexes them in the API process. Keep upload sizes, concurrent work, provider batches, retries, and evidence budgets bounded. Before increasing throughput or upload limits, measure memory use, queue depth, and latency. Durable object storage and a bounded worker queue are options when restart recovery or higher throughput requires them.
- The current parser extracts native PDF text and detects regular digital tables from text positions (verified on synthetic files in `demo/`). Treat OCR, merged cells and nested headers as planned capabilities until they are implemented and verified on representative documents.
- During replacement, keep the old version active until the new one is indexed. During deletion, exclude the document from retrieval before cleanup and verify that old vectors and late jobs cannot make it searchable again. Confirm the deletion flow also redacts saved answers that cited the document.
- Keep the existing feature layout as the app grows. Extract a helper when it clarifies a workflow or removes real duplication. Introduce another service, worker, or package when it solves a concrete problem.

## Coding conventions

- Use kebab-case for filenames, PascalCase for components and types, and camelCase for functions, variables, and props. Keep framework filenames such as `page.tsx` and `layout.tsx`. Name hooks `useSomething`, callback props `onSomething`, and local handlers `handleSomething`. Call ordinary React hooks at the top level.
- Prefer named `const` arrow functions for new components, standalone helpers, and callbacks. Use lexical `this` when a callback needs its surrounding context. Keep class methods where needed for inheritance, such as `HybridRetriever` extending LangChain's `BaseRetriever`. Keep custom error classes when middleware uses `instanceof`.
- Keep strict TypeScript. Narrow `unknown` at external boundaries, use `import type` for types, and group reusable contracts by domain. Keep schema-derived types beside their schemas and update the frontend API client and response types when an endpoint changes.
- Keep Express routers focused on middleware, validation, and HTTP responses. Put workflow logic in the feature service and SDK calls in the integration adapter. Follow the existing JSON contract. Success returns the endpoint payload directly, and errors use `{ error: string }`. Let the existing Express error middleware handle route failures.
- Keep server components where they fit. Use client components for hooks, browser APIs, or interaction. Use the `@/` alias for cross-feature frontend imports and match named or default imports to the module's exports. Check the installed Next.js docs in `frontend/node_modules/next/dist/docs/` before changing framework behavior.
- Prefer early returns, descriptive names, and a small number of clear branches. Keep simple logic near its caller. Keep unrelated moves, formatting, and dependency changes out of feature work.
- Keep comments sparse. Use them for non-obvious constraints, compatibility decisions, or why a workaround exists. Remove comments that repeat a name, type, or visible control flow.

## Privacy and verification

- Document configuration through placeholder values in the example environment files. Keep credentials, session tokens, private URLs, account identifiers, raw provider errors, user prompts, and real PDF contents out of public docs, fixtures, and logs. Treat all `NEXT_PUBLIC_*` values as browser-visible.
- From `backend/`, run `npm run typecheck` and `npm test` for backend changes. From `frontend/`, run `npm run lint` and `npx tsc --noEmit --incremental false` for frontend changes. Install dependencies with `npm ci` from the directory you are working in.
- For RAG changes, verify a paraphrased question, an exact identifier, an unsupported question, accurate page citations, and two-account isolation using synthetic files and test accounts. For upload changes, verify the size boundary, invalid files, and failure states. Report the checks that actually ran and distinguish local checks from deployment checks.

**Verification example.** An assistant initially expected Multer to reject a file at the configured limit. A local multipart test with synthetic content showed that the file at the limit reached PDF validation and the file one byte over returned HTTP 413. The observed behavior corrected the test expectation.
