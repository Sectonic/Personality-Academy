# Personality Academy

Personality Academy helps people learn Objective Personality, explore patterns in their own behavior and search a directory of recorded types. It supports guest chats and optional accounts. The website uses TanStack Start, React, Tailwind CSS 4 and Vercel UI SDK.

Read the [agent brief and evaluation guide](docs/agent-quality.md) for architecture, examples and the private OPS inventory. See [AGENTS.md](../../AGENTS.md) for contribution rules.

## Run locally

Run these commands from `apps/web` with Bun and Docker. Set `POSTGRES_PASSWORD` and `DATABASE_URL` in the ignored local environment file. Use the local database for all development and verification.

```sh
(cd ../.. && bun install --frozen-lockfile)
bun run db:up
bun run db:migrate
# Only for an initial scan or refresh, using your signed-in Aside account
bun run db:scan u2
bun run db:import
bun run dev
```

Open [the landing page](http://localhost:3210/) or [the app](http://localhost:3210/app). Use the port Vite prints if 3210 is occupied.

## Live chat and directory

- Home at `/app` opens a fresh composer. Browse the directory at `/app/search`, build a type at `/app/chart` or explore directory analytics at `/app/analytics`. Learn at `/app/learn` offers 40 lessons across 11 chapters. Previewing a lesson is free. Start lesson sends the opening request and uses one message. Continue and Revisit reopen the lesson from Learn, outside the Recent list. Lesson conversations stay on their topic across reloads. The browser remembers visits and covered objectives in local storage. Coverage measures what the tutor explained, never learner mastery.
- The chat activity disclosure shows application events and safe tool labels. Public snapshots include only the displayed workspace label and detail. The underlying starting context, activity and objective indices stay private. Run `bun run db:migrate` before rollout so the starting page or chart selections survive reloads in `chat_thread.entry_context`.
- Directory analytics accepts named categories or a range. For positions 6–9 by frequency, use `top: 4` and `offset: 5`. Ties break alphabetically. Percentages always use the full filtered population, including omitted categories.

- Type Search has one bar. `POST /api/search` reads the query with a single Gemini Decision 2 request that asks about 135 traits, each wanted, ruled out or not said, and which words are a person's name. `src/type-query.ts` holds the traits and resolves them against the 512 types. A second, smaller request finds the words behind each filter, for the pills in the bar. A reading costs about $0.0014 and counts toward `PA_DAILY_BUDGET_USD`. Without `GEMINI_API_KEY`, or once the budget is spent, the bar searches names only.
- TanStack Start streams Gemini or Inkling through the Vercel AI SDK. Gemini 3.8 Flash is the default with `GEMINI_API_KEY`. Set `PA_CHAT_PROVIDER=inkling` and supply `TINKER_API_KEY` to opt into Tinker Serving. Inkling selects voice-recovery-292 unless `TINKER_MODEL` specifies a different full serving ID. Gemini 3.1 Flash-Lite names new chats. On follow-ups, Gemini Decision 2 chooses whether to keep or rename the chat. Flash-Lite writes a replacement only when the Decisions API chooses rename. The decision considers the current title, opening question and up to eight recent exchanges. Manual renames disable automatic titles. One message can be 25,000 characters. A request carries whole recent turns, each reply with everything its cards showed, up to about 48,000 tokens (`historyBudget` in `src/limits.ts`). Once the turns since the last summary pass 24,000 tokens or 18 turns, Gemini 3.8 Flash takes notes on all but the newest 12,000 tokens or 10 turns while the reply is written. The notes are read from the saved turns, so they cover any the page no longer sends. What the person said is kept as a list of facts that the code carries from one set of notes to the next: a new set can add facts or name one as corrected, never drop the rest. Only a short recap is rewritten. Notes are saved in that turn's `details`, stay on the server and open the next request. The model chooses every tool from its description. Do not add wording checks that force, hide or replace one. Gemini refuses some prompts outright when it misreads the Animals C and P, as in `i am MM Se/Fi CP/S(B)`, and capitals do not prevent it. `src/server/gemini.ts` therefore writes “OPS type” or “OPS Animals” before each legal code in the person's words. Only the request changes, never what is stored or shown. The log's `blocked` field says whether Gemini refused the input or the output, and its category. The assistant can search older messages in that same conversation in pages of five excerpts. The server scopes each search to the visitor, thread and turns before the current request.
- A person's OPS type comes only from the directory. `src/type-claims.ts` reads each reply as it streams and compares every name and code with the `person` table, in prose, lists and tables. At the first wrong type, or a type for someone the directory lacks, the draft is dropped before the code is shown and written once more from the exact rows. A second mistake is corrected in place. The log line `[chat] types corrected` counts both. The check reads what the assistant writes and never routes on the person's words.
- A figure such as `::diagram` or `::stack` needs a line of its own. When a reply puts one in a table or a sentence, `misplacedFigures` in `src/notation.ts` finds it as it streams. The draft is dropped and written again with the line quoted, at most twice, sharing that limit with the type check. If it still slips, the figure is drawn as small marks. The log line `[chat] figures corrected` counts these.
- The assistant can ask Gemini 3.8 Flash for Google-grounded passages. The server resolves citation keys against the returned URLs. Chat shows inline citations without a source list or Google suggestions.
- Markdown images load directly from public HTTPS hosts. The host sees the browser request and full image URL, with no page referrer. A YouTube link in its own paragraph embeds a privacy-enhanced player. Links inside prose stay clickable.
- Postgres saves accepted questions, replies, inline visuals, titles and pins. Guests use an anonymous HttpOnly cookie. Verified users load history from their account. The URL `/app/<threadId>` selects the open conversation, while `/app` starts a new one. The ID alone does not grant access. Clearing the guest cookie loses access to unsaved threads. Deleting a chat removes its turns. Unsent queued messages do not survive a reload.
- Accepted generations run on the server. Run `bun run db:migrate` before upgrading for the run ID and lease columns. Refresh reconnects to saved progress without a second model request. Explicit Stop clears the lease. Retry sends the original question as a new message and uses one allowance. Automatic tool corrections stay within the current message.
- The worker uses Vercel waitUntil and a three-minute generation deadline. Configure the host to allow that duration. An interrupted server process cannot resume inference. Its unfinished turn becomes stopped after the four-minute lease expires.
- Recent loads 25 summaries at a time by last activity. The first page also includes pinned titles and the selected chat, even when it is older. Opening a saved chat loads its last 20 turns. Scrolling up fetches earlier turns by ID. Run `bun run db:migrate` when upgrading an existing database to backfill the activity index without reimporting the directory.
- At midnight UTC both daily allowances reset. Each accepted send counts against 20 per guest when accounts are enabled, 50 per account and 125 per shared IP. An account with verified membership of the PA Discord server gets 200, counted against a separate 500 per shared IP. Only a keyed digest of the IP is stored. On Vercel the server uses the platform’s client address header. For local runs without a client address all requests share the loopback bucket. Clearing cookies does not reset the network counter.
- The Aside scan reads the OPS Celebrity Archive into `.review.local/ops.json`. Keep this file local. Import validates the codes against 512 types and upserts people. Missing Social Types stay unknown. Portraits load from Wix. The archive cards provide no individual profile URLs.
- Type Search and the assistant's `searchPeople` share one filter model, `src/people-filter.ts`: conditions that must all hold, each met by any of its traits or, with `not`, by none. A trait is one of the 135 in `src/type-query.ts` or part of a type code such as `BP/C(S)`. The assistant fills it in itself. Searches saved in older chats keep their own fields and still page.
- The agent selects directory filters. Search shows four people initially. Show more opens numbered pages of up to twelve matches from `/api/people`. Show less restores the original four. Paging does not spend a message.

## Abuse and spending controls

Run `bun run db:migrate` before starting the updated server. The Postgres database is the shared ledger for all instances. Chat history has no automatic expiry.

- Admission stops at 10,000 accepted messages or a $300 estimated budget each UTC day, whichever comes first. Set `PA_DAILY_BUDGET_USD` to lower the budget, including zero to disable paid requests. Each new reply must have $1.50 available. Reservations, personal and network counters and concurrency checks commit together. Two simultaneous replies per visitor and four per network are allowed.
- Completed replies release unused funds based on estimated Inkling, Flash and Flash-Lite token costs and reported Google Search queries. Failure or interruption retains at least the reservation. A lost worker releases its concurrency slot after four minutes. The app cannot guarantee the provider invoice. Prices, delayed billing, unreported usage and other clients sharing the key can differ. Review [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) and set a separate [provider spend cap](https://ai.google.dev/gemini-api/docs/billing#project-spend-caps) where available.
- Each fixed minute allows 10 chat requests, 40 directory searches or pages and 20 analytics queries per browser cookie. Shared network limits are 25, 100 and 50 respectively. Network-only limits are 20 sharing requests, 120 history or usage requests and 360 reconnect polls. Request counts include rejected attempts. Only temporary accounting rows are pruned.
- Chat silently checks same-origin JSON requests and a signed, short-lived HttpOnly session cookie from the usage endpoint. The browser renews it once if needed. This checks session continuity, not human identity. No CAPTCHA or third-party verification script runs.

## Check changes

```sh
bun db/prepare.ts
bun run check
bun run check:db
bun run build
```

The checks run lint, strict TypeScript and the offline tests, then local Postgres integration tests. Use `bun run check:ops` to verify the separate private sources when available. See the [evaluation guide](docs/agent-quality.md) before running paid model calls.

Use [DESIGN.md](./DESIGN.md) for visual rules. Make website changes in [src](./src/).

## Deploying the web root

Use `apps/web` as the Vercel Root Directory with Bun and Node 22. Provision Postgres with the schema and listed directory first. The build reads aggregate counts from that database and generates the logo from the same vector source as the social preview. No migration or import runs during build. On a fresh checkout run `bun db/prepare.ts` before standalone typechecks or tests. The normal build and dev scripts already do this.

- Run `bun run build` and `PORT=3287 bun run preview` with server environment variables available. Verify with `node db/verify-build.mjs`.
- Run `bun run build:vercel` and `node db/verify-build.mjs --vercel` to exercise the production function locally. Both checks require a local database. Use Node's --env-file option if needed.
- Configure DATABASE_URL, PA_NETWORK_SECRET and the selected chat provider credentials in the deployment environment. Enable PA_SUPERMEMORY_READ_KEY for retrieval. The separate import credential stays off the web server.

## Portrait staging and cutover

The featured examples use the same directory images as search. Run `bun run portraits:stage` against local Postgres. The excluded staging directory holds originals and three WebP sizes. Reruns skip completed files. The staging tool never contacts R2.

Run `bun run portraits:sync --dry-run` to decode and verify every listed variant locally. Only `--apply` uploads. The upload machine needs R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_PUBLIC_BASE_URL. Set R2_PUBLIC_BASE_URL on the web server as well. The sync checks every public object byte for byte before switching the database in one transaction. Changing a source filename or unsetting the public base restores the original Wix URL. Keep the original filename intact on reimport.

## Agent visuals

Assistant messages are stored as Markdown. A standalone `<!--visual-->` line places the saved visual between blocks. Only the server can supply the typed visual payload. The marker cannot run a query or load arbitrary components. Markers consume the ordered list of visuals one at a time. Any remaining visuals follow the text. Legacy replies containing a single visual still load.

The agent can choose a visual from the question and previous results. A follow-up can switch from a chart to profiles or from a comparison to a spectrum.

- `analytics` counts listed profiles using the same filters as search. Each group has its own denominator, including when only the top results are shown. Use `match` with `anyOf` for overlapping groups counted once. NF and SF refer to the two Savior letters in either order. Missing Social Types appear as Unrecorded. Use `top` for most common or `bottom` for least common (1–12 examples). Rankings skip unrepresented categories unless `includeZero` is set with `bottom`. If a tie extends beyond the rows shown, the tool reports the full tie size.

- `searchPeople` looks up directory records. A single match opens the same type view as a named person.
- `showTypes` presents one to six subjects in the same view. A subject can be a name, full OPS code or Animal order. Missing information stays unknown.
- `spectrum` takes one to four subjects and one to five trait axes. The server resolves named people, full codes and groups of possible types. Each pole uses PA-old’s percentages and ranks. A partial code highlights only bands containing legal completions. A single Animal means all types leading with it. Positions describe Academy rankings, not measurements or population percentiles.
- `practice` creates a short exercise from the current conversation. Each step has an observation, question, options, answer and explanation. The original homepage example remains fixed.

The legacy TypeChart scoring rules in `src/rank.ts` calculate all five ranks for each of the 512 types, including ties.

Each histogram uses 16 equal bands. Each listed person contributes once to each pole. Bar heights are normalized to the busiest band across all ten poles. The directory import refreshes the aggregate counts in `src/trait-counts.json`. Run `bun db/trait-counts.ts` to refresh them separately before building. The displayed rank uses all possible codes, independent of how many people are listed.

## Sharing

Opening Share creates a public, read-only snapshot of the title and completed exchanges. Closing the menu leaves that snapshot accessible by link. Reopening Share reuses an unchanged snapshot. A changed conversation gets a new link and older links keep their original contents. Deleting the chat invalidates its links. Copies or cached previews can persist elsewhere.

The production origin for canonical links, cards and the sitemap is `https://personality.academy`. Only the homepage is listed. Chats and snapshots send `noindex`. The public share ID is distinct from the private thread ID. Keep request logs private as they may contain share links.

Run `bun db/verify-share.ts 3271` against a local server on that port using the same database to check sharing, metadata, PNG sizing and revocation with disposable test data.

## OPS catalog

Run `bun run db:migrate` and then `bun db/catalog.ts <stage-1-root> <absolute-path-to-ops.sqlite>` to provision a fresh database. The importer uses that checkout’s Python environment and read-only training reader. It replaces the local search corpus transactionally. Run `bun db/verify-catalog.ts` to check the import. Keep the source material in the private server database. Runtime queries need only Postgres.

The model has one read-only OPS reference tool, `searchKnowledge`. It returns passages directly. PostgreSQL handles glossary aliases, source-specific verification and fallback when semantic retrieval has no results. The import excludes held-out recordings and teaching answers.

## Supermemory

Set PA_SUPERMEMORY_READ_KEY to a read-only key scoped to `sujal-personality-academy-v2`. Run `bun run db:migrate` before upgrading to add the per-turn recall keys. Automatic retrieval runs on normal chat turns, including personal questions, typing interviews and follow-ups. It skips no-lookup turns, chart entries, trivial greetings and direct exact-type lookups that never call the model. For conversational retrieval, the server sends the latest user question and up to two preceding user messages to Supermemory as a bounded search query. Assistant replies are excluded so a wrong answer cannot steer the next search. It removes serialized cards, URLs, emails and long numbers. Personal details may remain. Supermemory rewrites the query and ranks generated memories and document chunks from `ops-curated-v1`. Connections between ranked matches help select up to five results. Inferences are marked tentative. The server records result IDs and text hashes in Postgres to skip repeats across the current turn and seven prior completed exchanges. The agent can call `searchKnowledge` for related concepts or request original passages from the Postgres catalog. Directory records and analytics stay in Postgres. Chat never writes to the namespace.

The offline sync requires the private, evidence-checked SQLite export at `.review.local/knowledge/knowledge.sqlite` and namespace keys in `~/.config/personality-academy/`. Keep the export and write key off the web server. Run `python3 db/knowledge-sync.py` with read-v2.key to compare inventory. Use `--apply` with write-v2.key to upload missing documents in source order. After an interrupted write, check inventory before resuming. Reposting an existing document can append content.

Indexing and automatic memory processing finish separately. The [extraction guide](docs/ops-memory.md) records the earlier raw-source pilot for comparison.

## Optional accounts

Keep the existing guest-only behavior until the database and at least one sign-in method are ready. Use a strong random `BETTER_AUTH_SECRET` and set `BETTER_AUTH_URL` to the origin serving the app. Use a separate secret and database in development. Run `bun db/auth-migrate.ts` against the intended `DATABASE_URL` after the ordinary migration and before enabling sign-in. This creates Better Auth tables, an internal owner mapping and a record of retired guest IDs.

- Email uses `RESEND_API_KEY` and `RESEND_FROM` with a verified sending domain. Signup and password reset use six-digit codes valid for ten minutes.
- Google uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Register the exact callback path `/api/auth/callback/google` on the app origin. The account page does not offer Google, only Discord and email.
- Discord uses `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`. See [Discord membership](#discord-membership).
- For local testing only, set `BETTER_AUTH_URL` to http://localhost:3272 and `PA_AUTH_TEST_DIR` to a fresh private temporary directory outside the project. Run `bun run dev --host localhost --port 3272 --strictPort` and `bun db/verify-accounts.ts`. The local mail sink replaces Resend and is disabled in production and on Vercel. Remove the temporary directory after testing.

## Attachments

A message can carry up to four files. The rules live in `src/attachments.ts` and run in the browser and on the server.

| Kind | Types | Limit |
| --- | --- | --- |
| Images | PNG, JPEG, WebP, BMP | 10 MB after the browser redraws them at 3072 px or less, which also drops location data. A BMP becomes a PNG |
| Documents | PDF | 25 MB |
| Audio | MP3, M4A, WAV, AAC, OGG, FLAC, Opus, WebM audio, AIFF | 25 MB |
| Text | .txt .md .markdown .csv .log .json .srt .vtt .tsv .html .xml .rtf .css .js, in UTF-8 | 1 MB |

Video is refused, including a WebM that holds a video track.

- **Storage.** Files go from the browser straight to a private Vercel Blob store. Create the store with private access, connect it to the project and include its read-write token, `BLOB_READ_WRITE_TOKEN`. Without the token the composer says that files can't be uploaded and everything else works.
- **Uploading.** `POST /api/files` checks the type, the size, a limit of 20 uploads a minute and about 1 GB a day for each address, then picks a random path. `POST /api/files/upload` gives the browser a token for that path, type and size only, for 15 minutes. Paths carry a keyed digest of the owner, never the visitor ID.
- **Reading.** `GET /api/files` streams a file to the visitor whose chat holds it, or to anyone with a shared link to that chat. The Blob address is never given out.
- **Keeping.** `chat_turn.details` stores each file's name, type, size and path. This needs no migration. Deleting a chat or an account deletes its files. Removing a file before sending deletes it too. A file uploaded in a tab that is closed before sending stays in the store.
- **Gemini.** The server reads each file from Blob and checks its bytes. Up to 4 MB goes inside the request. Anything larger goes through the Gemini Files API, which keeps it for 48 hours, so follow-ups and tool steps reuse it. A signed Blob address would work only up to Gemini's limit of 15 MB for each address.
- **Follow-ups.** Each request carries the last eight files at most, newest first, within 250,000 tokens. Older ones are only named. Inkling does not accept files.

A request to `/api/chat` holds words and file references only and can be 1 MB.

`chat_turn.run_id` is also the key of that turn's row in `ai_spend`, so the cost of a reply is `join ai_spend s on s.run = chat_turn.run_id`. Spend rows are kept for seven days. `chat_turn.created_at` is when a turn was asked. Turns from before that column carry the time of the migration.

Signed-in users can save their own OPS type in Settings and choose with “My type” by the composer whether chat uses it, in every chat. `user_type` holds one row per account, created by `bun run db:migrate`. Run that before deploying, because deleting an account also clears this table. `/api/type` reads and changes it and answers 401 for guests. A chat keeps the first saved type it meets, in `chat_thread.type_context`, so changing or removing the saved type starts with the next chat wherever it was done. A first type counts in the open chat at once. The switch covers every chat, including one that keeps a type the account no longer has. The assistant is told whether a type is saved and whether the switch is on. It gets the type itself only while the switch is on, and never in typing practice, quizzes or requests not to be typed. For someone with nothing saved it can write `<!--put-in-type-->`, which the app draws as a button that opens the picker. When a signed-in person asks for it with a complete code, the model can call `setSavedType` or `clearSavedType` instead. Both check the code as Settings does and report whether the change starts in this chat or the next. Neither can move the switch. Share links never copy the setting. If a reply used the type, the Share menu says the replies may mention it.

Signing in imports this browser’s guest history, shares, lesson progress and daily usage. Overlapping lessons use the account thread. Each guest can be claimed once. The daily limit includes guest use. Logging out returns to a fresh guest. Workspace shortcuts stay in the browser.

## Discord membership

Signing in with Discord, or connecting it in Settings, lets the server confirm that someone is in the PA Discord server. Verified members get 200 messages a day instead of 50.

1. Run `bun run db:migrate` and then `bun db/auth-migrate.ts` against the intended `DATABASE_URL`. The first widens the usage counters. The second creates `pa_discord` and makes each Google or Discord identity unique. It stops if one is already attached to two accounts. Do both before setting the Discord variables.
2. In the Discord Developer Portal, open the application's OAuth2 page and add these redirects exactly:
   - `https://personality.academy/api/auth/callback/discord`
   - `http://localhost:3210/api/auth/callback/discord` for development, matching the port in `BETTER_AUTH_URL`
3. Set the server variables.

| Variable | Value |
| --- | --- |
| `DISCORD_CLIENT_ID` | The application's client ID |
| `DISCORD_CLIENT_SECRET` | The application's client secret |
| `DISCORD_GUILD_ID` | Optional. The server to check, `834150982811123782` by default |

The app requests `identify`, `email` and `guilds`. It needs no bot. The server asks Discord for the person's server list and stores only whether the PA server is in it, plus their display name and avatar. Better Auth encrypts the stored tokens.

- Membership is checked on sign-in, on linking and when someone presses Re-check membership. A positive answer is refreshed after a day and a negative one after 15 minutes. That refresh runs after the response, so chat never waits for Discord.
- A rate limit or outage keeps the last answer. The larger allowance ends three days after checks start failing.
- A Discord account needs a verified email address to sign up or link. One Discord account can belong to one Personality Academy account. The 200 messages are also counted against a keyed digest of the Discord ID, so moving it to another account or signing up again does not reset the day.

Run `bun run check:discord` against a migrated local database to exercise these flows through the real routes with a simulated Discord.
