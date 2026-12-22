# Personality Academy

Install Bun 1.3.13 or newer and run `bun install --frozen-lockfile` here. The [web setup](apps/web/README.md) covers Docker, local Postgres and initial data. Run web-specific commands from `apps/web`, including `bun db/prepare.ts` before the first standalone check. Keep the ignored `.env.local` and `.review.local` there. When reusing local files, use absolute symlinks and check the target database before running imports.

- `bun run dev:web` starts the TanStack Start app on port 3210.
- `bun run check` runs `lint`, `typecheck` and `test` across both workspaces.
- Deploy only `apps/web`. Set the Vercel Root Directory to `apps/web` at cutover, with access to the workspace lockfile outside that directory. Its [Vercel configuration](apps/web/vercel.json) runs `bun run build:vercel`.

## Local OPS evaluations

From `apps/web`, run `bun run db:up`, `bun run db:migrate` and `bun run db:import-kb`. The importer opens `OPS_SQLITE_PATH` read-only, defaulting to `/Volumes/VeneDev/Sujal/Projects/ops-kb-data/ops.sqlite`. It copies stored half-precision embeddings and upserts by ID. It does not remove old IDs. Keep the corpus outside Git. The running app only needs Postgres.

Compose uses PostgreSQL 17. Check the volume's PG_VERSION before reuse. For a different major, take a logical dump with the original server, restore to a new PG17 volume and verify directory counts before switching. Keep the original volume intact.

Before deployment, use a direct database connection with pgvector 0.7+ available on the search path. Run the migration as a role allowed to create extensions, or have the database administrator enable `vector` first. Run the import from a trusted machine. The server role must have access to the new tables under row-level security.

Set **TYPING_API_ADMIN_KEY** on the server and trusted runner whenever an agent can reach the API. Without a key, local processes can create unrestricted sessions and inspect logs. Use keyless mode only for trusted local development. Give sandboxed agents only `OPS_API_URL` and `OPS_SESSION_TOKEN`. Keep the admin key, Azure variables, server filesystem and database inaccessible to them.

Send JSON with `Authorization: Bearer <admin key>` (omit for keyless local use).

- `POST /api/typing/sessions` accepts an object with optional `personId`, `subjectName`, `evalRunId`, `label`, and string arrays `excludeTerms`, `excludeKinds`, `excludeSourceIds`. It returns `sessionId` and `token`. Omit personId for new subjects. A supplied subjectName and each excluded term are case-insensitive whole phrases. A match in an ID, title or body removes the whole source.
- `GET /api/typing/sessions/:id/logs` returns session metadata and persistent per-call logs. `filtered` counts removed candidates (unique chunks for search), `blocked` marks rejected calls. Logs include arguments and remain private to the runner.

Use the session token as the bearer credential for the following POSTs. Run the CLI from the root with `bun run ops-kb` or put `node_modules/.bin` on PATH.

| Command | Endpoint | JSON fields |
| --- | --- | --- |
| `ops-kb search "social types" --kind library --limit 5` | `/api/typing/search` | `query`, optional `kind`, `limit`, `backend` |
| `ops-kb glossary Play` | `/api/typing/glossary` | `term`, optional `limit` |
| `ops-kb passage <source_id> --start 1 --end 20` | `/api/typing/passage` | `sourceId`, optional inclusive one-based `start`, `end` |

Append `--json` for raw responses. Search and glossary return up to 12 hits. Passage returns up to 60 lines. Blocked and missing direct reads return the same 404. Search uses PostgreSQL English full-text search. With `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_API_KEY`, or alternatively `OPENAI_API_KEY`, the server sends the query to the configured provider for a 1024-dimensional text-embedding-3-large vector and fuses semantic and lexical ranks. Embedding failures fall back to FTS.

Set `backend` to `supermemory` in the search body, or use `--backend supermemory` or `OPS_KB_BACKEND=supermemory` with the CLI. The default is `postgres`. The Supermemory backend needs `PA_SUPERMEMORY_READ_KEY` on the server and sends it the query. It returns `{ backend, mode, hits }`. Each hit has `type` (`memory` or `chunk`), `sourceId`, `kind`, `title`, `section`, `similarity` and `text`. Pass `sourceId` to the passage endpoint to read the original.

Both backends apply the same session exclusions. For Supermemory, a source is withheld when its original body or any text returned for it matches. The server ranks 100 candidates and applies `kind` to them afterwards, so narrow kinds such as `ebook` can return fewer hits than `limit`. If Supermemory fails, the request returns 502 and never falls back to Postgres. Each log row records its `backend`. `filtered` counts the candidates removed before `limit` was reached.

The CLI defaults to `http://localhost:3210`. With the local app running on that port and the KB imported, run `bun run check:typing` from `apps/web`. It exercises the CLI, session restrictions, audit records and hybrid retrieval with a stored query vector. Leave provider keys unset for offline verification. Run `bun run check:supermemory` to test the Supermemory backend against the live namespace.
