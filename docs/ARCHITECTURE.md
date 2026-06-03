# Architecture

A short map of how the pieces fit together, so you know where to make a change.

## Design principles

1. **Privacy before prompts.** Customer identifiers are redacted before any LLM
   boundary.
2. **Rules beat prompts.** Booking, payment, refund, medical, legal, and
   financial boundaries live in deterministic JavaScript, not prompt text.
3. **Human-in-the-loop by default.** Risky or uncertain cases go to staff review
   instead of being sent automatically.
4. **Dependency-light.** Everything is plain Node.js stdlib; no production npm
   dependencies. Tests are plain `node:assert`.

## Request pipeline

```text
customer channel
  -> channel adapter        normalize inbound payload
  -> conversation context   stitch fragmented follow-ups
  -> privacy filter         redact PII, flag locale-specific risk
  -> privacy gateway        send / review / block routing
  -> intent classifier      stable intents (Traditional Chinese / English / mixed)
  -> package ops context    package / membership facts
  -> knowledge base         approved-only answers + grounding IDs
  -> promotion sync context current approved promotions
  -> business rules         deterministic policy + capability contract
  -> private business mock  booking / order / stock / payment facts
  -> model router           no-LLM / Haiku / Sonnet by action and risk
  -> AI draft engine        grounded draft or staff-only summary
  -> safety checker         final deterministic gate before anything is sent
  -> send reply OR staff inbox
```

Each stage is its own top-level `… ver 1.0/` folder with `src/`, `test/`, and a
`README.md`. The `end-to-end pipeline ver 1.0/` module wires them together.

## Module map

| Module | Responsibility |
|---|---|
| `privacy filter ver 1.0` | Redact PII; flag risk before any LLM call. |
| `privacy gateway ver 1.0` | Route sanitized messages: send, review, or block. |
| `intent classifier ver 1.0` | Classify Traditional Chinese / English / mixed enquiries. |
| `knowledge base ver 1.0` | Approved-only answers and grounding IDs. |
| `business rules ver 1.0` | Deterministic policy gate and capability contract. |
| `google drive promo sync ver 1.0` | Promotion sync with configurable UTC+8 locale-time expiry. |
| `AI draft engine ver 1.0` | Produce grounded drafts or staff-only summaries. |
| `safety checker ver 1.0` | Re-validate drafts before anything can be sent. |
| `channel adapter ver 1.0` | Normalize WhatsApp / IG / FB / website payloads. |
| `model router ver 1.0` | Choose no-LLM / Haiku / Sonnet by action and risk. |
| `private business backend mock ver 1.0` | Mock booking, order, stock, payment facts. |
| `staff inbox ver 1.0` | In-memory review / handoff queue. |
| `conversation context ver 1.0` | Deterministic stitching before the pipeline. |
| `end-to-end pipeline ver 1.0` | Orchestrates the whole local workflow. |

## Reusable maintainer guardrails

[`maintainer-automation/`](../maintainer-automation/) applies the same
philosophy to maintaining the repository itself: deterministic PR-risk
classification, a secrets/PII scanner, and an unsafe-automation detector that
keeps LLM output from auto-merging or auto-sending. See
[`examples/github-action-pr-review/`](../examples/github-action-pr-review/) for a
workflow template and
[`red-team-cases/oss-maintainer-security.md`](../red-team-cases/oss-maintainer-security.md)
for the adversarial cases it is designed to survive.

## Testing

```bash
npm test          # discovers and runs every *.test.js with Node
npm run test:verbose
```

The runner ([`scripts/run-tests.js`](../scripts/run-tests.js)) walks the tree and
runs each `*.test.js` in its own process, skipping generated-output folders.
