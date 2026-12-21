# Personality Academy

Install Bun 1.3.13 or newer and run `bun install --frozen-lockfile` here. The [web setup](apps/web/README.md) covers Docker, local Postgres and initial data. Run web-specific commands from `apps/web`, including `bun db/prepare.ts` before the first standalone check. Keep the ignored `.env.local` and `.review.local` there. When reusing local files, use absolute symlinks and check the target database before running imports.

- `bun run dev:web` starts the TanStack Start app on port 3210.
- `bun run dev:eval-api` starts the loopback API on port 3211 or `PORT`.
- `bun run check` runs `lint`, `typecheck` and `test` across all three workspaces.
- Deploy only `apps/web`. Set the Vercel Root Directory to `apps/web` at cutover, with access to the workspace lockfile outside that directory. Its [Vercel configuration](apps/web/vercel.json) runs `bun run build:vercel`.

## Local OPS evaluations

The API opens `OPS_SQLITE_PATH` read-only, defaulting to `/Volumes/VeneDev/Sujal/Projects/ops-kb-data/ops.sqlite`. Use a fixed index for the lifetime of the process. Restart to change indexes or clear sessions, cached vectors and private telemetry. Keep the corpus outside the repository.

Set **EVAL_API_ADMIN_KEY** on the server and trusted runner whenever an agent can reach the API. Without a key, local processes can create unrestricted sessions and inspect logs. Use keyless mode only for trusted local development. Give sandboxed agents only `OPS_API_URL` and `OPS_SESSION_TOKEN`. Keep the admin key, Azure variables, server filesystem and database inaccessible to them.

Send JSON with `Authorization: Bearer <admin key>` (omit for keyless local use).

- `POST /sessions` accepts an object with optional `subjectSlug`, `label`, and string arrays `excludeTerms`, `excludeKinds`, `excludeSourceIds`. It returns `sessionId` and `token`. Slug words and the full name join the case-insensitive exclusion list. A match in a title, body or any chunk removes the whole source.
- `GET /sessions/:id/logs` returns the label and per-call logs. `filtered` counts removed candidates (unique chunks for search), `blocked` marks rejected calls. Logs include arguments and remain private to the runner.

Use the session token as the bearer credential for the following POSTs. Run the CLI from the root with `bun run ops-kb` or put `node_modules/.bin` on PATH.

| Command | Endpoint | JSON fields |
| --- | --- | --- |
| `ops-kb search "social types" --kind library --limit 5` | `/v1/search` | `query`, optional `kind`, `limit` |
| `ops-kb glossary Play` | `/v1/glossary` | `term`, optional `limit` |
| `ops-kb passage <source_id> --start 1 --end 20` | `/v1/passage` | `source_id`, optional inclusive one-based `start`, `end` |

Append `--json` for raw responses. Search and glossary return up to 12 hits. Passage returns up to 60 lines. Blocked and missing direct reads return the same 404. Search uses FTS5 BM25. With `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_API_KEY`, the server sends the query to Azure for a 1024-dimensional text-embedding-3-large vector and fuses semantic and lexical ranks. Embedding failures fall back to FTS.

Tests use the real index when present. Set `OPS_SQLITE_PATH` explicitly to require it. Live Azure calls are opt-in and billable. With both Azure variables exported, run `OPS_TEST_AZURE=1 bun run test`. See [AGENTS.md](AGENTS.md) for contribution rules.
