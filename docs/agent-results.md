# Academy evaluation · 20 December 2026

The goal was to improve how the website teaches OPS, helps people reason about personal experiences and decides when a visual is worth showing. The last two runs used the same agent, Gemini 3.8 Flash, the local directory and catalog, and configured read-only retrieval. The judge was GPT-6.3-Astra on Azure.

## Results before integration with main

| Run | Conversations | Replies completed | Useful | Mixed | Miss |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development cases (`academy`) | 34 | 40 | 31 | 3 | 0 |
| Fresh cases (`fresh`) | 6 | 9 | 5 | 1 | 0 |

The six fresh prompts were written after tuning. These runs predate integration with the updated lesson opening and retry behavior on main. They covered a work and home contrast, a meeting, a directory follow-up, an incorrect premise, a cooking lesson and an unrelated rewrite. They are now part of the [40-case suite](../evals/cases.ts). The sample is small and synthetic. These numbers do not estimate how often real users get good answers.

All deterministic checks passed. One chart answer used an inline combination where a standalone diagram was required. The renderer fell back to symbols and the checker flagged it for review. The grade remained useful because the answer conveyed the legal choices.

## What still needs work

| Case | Observation | Better behavior |
| --- | --- | --- |
| `statistics` | Correct distribution, unsupported explanation of sample bias | Describe the recorded population and omit a causal story without evidence. |
| `axis` | Correct Ni–Se diagram, abstract explanation | Show one concrete moment, such as changing a recipe after tasting it. |
| `workspace` | Referred to a chart as the visitor’s type | Describe the selected chart until its owner is known. |
| `collaboration` | Suggested time limits but left the user mediating | Give all three people a concrete role in the decision. |
| `chart-selection` | One combination was embedded in prose | Use words there, or put the interactive combination on its own line. |

## Evidence and limits

- The earlier comparison used 28 development prompts. One ebook response was empty. Three separate retries completed and the original cause is unknown. Among 27 completed pairs, 12 improved, one regressed on a class explanation and 14 kept their rating. Useful ratings went from 13 to 24. The runner moved from batches to rolling workers with three concurrent cases. Later agent changes followed, so these pairs measure an earlier revision.
- A single judge saw both anonymous replies in randomized order during paired grading. Three identical baseline answers received different grades across comparisons. The latest runs were graded separately. Source titles and UI summaries cannot verify every claim. The directory’s 180 listed Ni leads were checked independently in Postgres. The partial Ni/Te spectrum request produced the expected spectrum in the last run.
- The 600-question exam stayed sealed. It was verified by hash and excluded from development and grading. No model was trained. See the [source inventory and reproduction guide](agent-quality.md).
- Production build, lint, strict TypeScript and 214 tests passed. Local checks exercised history isolation, quotas, catalog retrieval, sharing and revocation. Browser checks covered 390 and 1280 CSS pixels, directory paging, chart selection and a persisted chat. The single Play combination had two controls. Flipping them by pointer and keyboard produced Blast and then Sleep.
- Four deliberately scoped lint exceptions remain for React effect updates during hydration, route transitions, search initialization and closing an expanded result. The rest of the codebase keeps the rule enabled.

## Engineering choices

**Foundational Thinking** put the conversation schema and turn decisions together. **Laziness Protocol** kept a single implementation of trait math. **Build the Lever** produced the rerunnable comparison and inventory scripts. **Test Behavior, Not Implementation** led to counting rendered symbols instead of directives. **Prove It Works** led to exercising the saved diagram with real controls. **Explain the Number** kept the failed pair visible and the fresh cases separate.
