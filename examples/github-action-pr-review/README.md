# Example: PR / release guardrails as a GitHub Action

> **This is an example template, not a ready-to-deploy workflow.** Copy it into
> another OSS repository and adapt the paths, then review it before enabling.
> It demonstrates **pull-request and release safety checks** — not a
> customer-support deployment.

It shows how an OSS maintainer can run the repo's deterministic
[`maintainer-automation`](../../maintainer-automation/) guardrails on every pull
request **before** any LLM-assisted review, so that:

- a diff containing **secrets or PII fails the job** and no model ever sees it;
- **high-risk PRs** (CI, deploy, lockfile, security-policy changes) are flagged
  for human review;
- the optional model step is **advisory only** — it can post a comment but can
  never auto-merge, push, or publish.

## Files

| File | Purpose |
|---|---|
| [`pr-guardrails.yml`](pr-guardrails.yml) | Example workflow. Copy to `.github/workflows/pr-guardrails.yml`. |
| [`run-guardrails.mjs`](run-guardrails.mjs) | Deterministic runner: classifies PR risk and scans changed files for secrets/PII. |

## Environment variables

This example uses **placeholder environment variables only**. Never commit real
keys; store them as repository secrets and reference them.

| Variable | Meaning | Notes |
|---|---|---|
| `OPENAI_API_KEY` | Key for the optional LLM review step | Placeholder. The step is skipped when it is empty. Provide via `secrets.OPENAI_API_KEY`. |

The deterministic gate (`run-guardrails.mjs`) needs **no** credentials and makes
no network calls — that is the point: the safety check cannot be defeated by a
missing or wrong key.

## Local try-out

```bash
# from the repo root
node examples/github-action-pr-review/run-guardrails.mjs
```

## Adapting it for your repo

1. Vendor `maintainer-automation/src/maintainerRiskChecks.js` (it is
   dependency-free) and fix the `require` path in `run-guardrails.mjs`.
2. Keep `permissions:` minimal — do **not** grant the job merge/push rights.
3. Treat the model output as advisory. Gate any mutating action behind a human,
   per [`evaluateAutomation`](../../maintainer-automation/src/maintainerRiskChecks.js).
4. Extend the same pattern to a release workflow: run the deterministic gate
   before tagging or publishing, and require a maintainer approval for the
   publish step.
