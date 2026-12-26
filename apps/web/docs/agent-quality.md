# Personality Academy engineering brief

An experienced evaluator would separate a missed lookup from a wrong inference or a distracting interface. Start with the actual conversation, tool output, directory rows, original source passages and rendered reply. Reproduce the failure before editing. Compare anonymous answers to identical questions, independently check the underlying facts, and exercise the controls in a browser. An attractive answer can still teach the wrong rule.

## Reusable brief

Make the website the primary application. Preserve the original OPS material and the frozen 600-question evaluation outside the web build. Make the agent's decisions easy to trace and its behavior easy to test. Use real conversational tasks to improve the system prompt, tools and rendered interface together. Prototype choices that can be tested, explain which result you recommend and why, and leave unresolved product preferences to the owner.

Help people learn OPS, examine their own patterns and understand others. Start with their actual question. Separate observations from guesses. A single story rarely settles a type. If several people are involved, keep their evidence separate and follow corrections. A good next step might be one question the person can actually ask.

Use a directory record for a known type, a retrieved passage for a source claim, and the legal choices in the chart for a partial type. Say when the evidence runs out. Teach a beginner one idea they can try. Give an experienced learner the distinction they asked about.

Teach visually. Whenever a reply explains, compares or explores an OPS idea, it draws it with figures, cards, symbols and structured Markdown, in casual chats about habits too. For “How do Se and Te make Play?”, show the interactive combination, let people change either part, and give a concrete example. A picture replaces a paragraph, so a visual reply is not a longer one. It shows the idea and never settles the person's type. Reserve a quiz for someone who wants practice. Honor requests for plain text or no lookup.

## Where to make changes

| Decision | Code | What to check |
| --- | --- | --- |
| What the user and workspace supplied | [turn.ts](../src/server/turn.ts), [entry.ts](../src/entry.ts), [transport.ts](../src/transport.ts) | Keep prior cards as data. A newer correction wins. |
| When to teach, ask or look up evidence. The model decides, from the guidance and tool descriptions. Never from a pattern match on the question | [guidance.ts](../src/server/guidance.ts), [turn.ts](../src/server/turn.ts), [curriculum.ts](../src/curriculum.ts) | Test personal stories, changed filters, short answers and ambiguous requests. |
| Which types a reply may give | [type-claims.ts](../src/type-claims.ts), [agent.ts](../src/server/agent.ts) | Every person and code pair matches the directory. Nothing guessed reaches the stream, the saved reply or a summary. A contrast or a lesson passes unchanged. |
| What an older turn is worth | [limits.ts](../src/limits.ts), [compaction.ts](../src/server/compaction.ts), [transport.ts](../src/transport.ts) | Turns are kept whole or summarized, never cut. Facts the person gave outlast every later summary. A summary is no source for a type. |
| How the agent acts | [agent.ts](../src/server/agent.ts), [visual-tools.ts](../src/server/visual-tools.ts) | Stream validated tool results. Keep retries bounded. Preserve source and visitor scope. |
| What a complete code settles | [decode.ts](../src/decode.ts), [decode-tool.ts](../src/server/decode-tool.ts) | Slots, Animals, dominance, activation and Glass Lizard come from this function, never from the model. |
| Which choices are possible | [coins.ts](../src/coins.ts), [ops.ts](../src/ops.ts), [traits.ts](../src/traits.ts), [rank.ts](../src/rank.ts) | Derive constraints from matching types. Directory frequencies and calculated ranks have different denominators. |
| What the reader sees | [notation.ts](../src/notation.ts), [notation-view.tsx](../src/notation-view.tsx), [inline.ts](../src/inline.ts) | Inspect rendered symbols, usable controls and card placement. Keep independent comparisons and code samples intact. |

## Run an evaluation

[The conversational suite](../evals/cases.ts) covers self-typing, other people, group comparisons, corrections, reflection, lessons, exercises, directory and chart work, source requests and ordinary questions. These are development examples. Keep a separate unseen sample for a release decision.

Run `bun run check` first. The offline tests render saved examples and check that no wording forces a tool, formatting and domain rules without calling a provider. For live checks, configure local Postgres, the directory and catalog, Gemini and optionally the read-only retrieval key as described in the README. Choose a new name for each run.

```sh
bun run eval:run before play play-short contrast self other pair
bun run eval:grade before
# After changing the assistant, repeat the same cases and settings.
bun run eval:run after play play-short contrast self other pair
bun run eval:grade before after --judge
# Omit case IDs for the whole suite.
bun run eval:run full
bun run eval:grade full --judge
```

The runner uses the website's history format, server response stream and Markdown renderer. Each case gets a fresh identity. The runner bypasses HTTP admission and the website's daily spend cap. It can use paid services and local tool counters. It saves each turn to the local database so summaries and older-message searches work, then deletes the conversation. Test reloads and actual interactions separately in the browser. Cases marked `types` fail when a named person's type differs from the directory. `saved` gives the person a saved type, as on the site. `avoid` lists mistakes seen in real replies, and the judge marks a conversation that makes one as a miss.

Grading without `--judge` is local. Hard failures include incomplete exchanges, duplicate identical cards, broken placement, and violations of an explicit no-tools or text-only request. A missing expected card, invalid notation or questionable attribution is a review prompt. Cases marked `visual` fail when the first reply has no diagram or card, or no heading, list, table or quote, and when any reply has no OPS symbol at all.

The optional Azure judge uses `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_API_KEY`. It receives synthetic questions, visible answers, display metadata, tool labels, returned card details and retrieved titles. Use synthetic data. It rates each completed conversation **useful**, **mixed** or **miss** and explains why. A two-run comparison hides labels and randomly orders the answers in one request. Grade by usefulness, grounding, uncertainty and interaction quality. No required phrases, prescribed length or universal widget count.

Read the full answer when a rating changes. Verify factual claims against the actual data. A single judge can vary, and a matching title alone cannot establish what a source says. Report incomplete turns separately and keep failed attempts. Save raw outputs and reports only under ignored `.review.local/`. Run directories are unique. Regrading a set of labels replaces its report.

## Private source inventory

Run `bun run check:ops` with Python 3.9 or newer. It reads the `ops-library-ingestion` and `ops-stage1-eval-suite` worktrees. Alternatively set `OPS_RAW` to the parent of `ops_library` and `ops_resources`, and `OPS_EVAL_DIR` to the directory with `eval.jsonl` and `v3work`. These can also point into an extracted private backup.

The verifier checks the fixed Stage 1 v3 exam hash, inventory and combined file digest. It can create a new owner-only archive outside the repository with `python3 scripts/verify_ops.py /private/path/new-backup.zip`. The archive includes the 600 questions and audit files, 737 glossary entries, 21 ebook sections, the class catalog and manifest, and original and normalized transcript text for 1,976 of 1,977 recordings. Raw video and model experiments remain in their original locations. The web catalog has its own import and exclusions.

**Missing transcript.** The private manifest identifies one failed recording with a duplicate media URL. Recover the correct source before marking the recording complete. Verify the content and review the inventory change before updating the fingerprint. Do not substitute another recording's transcript.

See the [December evaluation results](agent-results.md) for measured outcomes and unresolved cases.
