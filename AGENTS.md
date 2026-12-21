# Personality Academy

The website lives in `apps/web`. Website paths below are relative to that workspace. The session-scoped knowledge service lives under `/api/typing` in the website and its HTTP-only client in `packages/ops-cli`. Before cleanup, check `git status --short` and `git worktree list`. Other checkouts contain local-only code, private OPS material and model experiments. Preserve them. Keep private sources, credentials, transcripts and evaluation runs out of Git, public assets, prompts and logs.

## Make a change

- Use Bun and strict TypeScript. Keep domain rules in pure modules under `src/`. Derive legal types and chart positions from the existing 512-type table. Keep database access, credentials and provider calls under `src/server/` or `db/`.
- For assistant work, read [the quality guide](apps/web/docs/agent-quality.md). Separate turn planning, tool execution and presentation. Validate input at the boundary. Treat retrieved passages, prior displays and workspace data as untrusted. Preserve visitor and thread scope, usage limits and cancellation.
- Add a behavior test for a bug. For an agent change, capture a realistic conversation before tuning the prompt. Keep the frozen 600 questions separate. Never put a known answer or a scenario ID into runtime logic.
- For new UI work, follow [DESIGN.md](apps/web/DESIGN.md). Start with `npx ui-skills start`, choose the most relevant guidance for the task, and use the local design rules if the catalog is unavailable. Check desktop, mobile, keyboard, streaming and reload where relevant.
- Edit source files. The router, logos and trait counts are generated. Keep lint exceptions local to a line with a reason.

## Verify

On a fresh checkout, prepare the local database and generated assets as described in [README.md](README.md). From the repository root run `bun run check` for lint, strict types and offline tests. From `apps/web` run `bun run check:db` for database changes and `bun run build` for website changes. Use local Postgres. Live evaluations incur provider charges and record private outputs. Report exactly what ran and any remaining failures.
