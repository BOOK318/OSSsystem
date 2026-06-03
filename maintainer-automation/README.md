# Maintainer Risk Checks (ver 0.1)

Deterministic, dependency-free guardrails for **OSS maintainer automation**, built
in the same style as the customer-support pipeline in this repo: rules beat
prompts, secrets and PII are filtered before any model call, and risky actions
require a human.

These functions are meant to run **before** any LLM-assisted PR review, issue
triage, or release step, and to decide whether an automated action may proceed
on its own or must wait for a maintainer.

## API

```js
const {
  classifyPullRequest,
  scanForSecretsAndPii,
  evaluateAutomation
} = require("./maintainer-automation/src/maintainerRiskChecks");

// 1. Risk-classify a PR from its changed files.
classifyPullRequest({ files: [".github/workflows/ci.yml"] });
//=> { level: "high", decision: "human-review", signals: ["ci_workflow_change"], reasons: [...] }

// 2. Scan a diff, fixture, or issue body for secrets and PII.
scanForSecretsAndPii("const key = 'sk-ant-...'");
//=> { clean: false, findings: [{ type: "secret", label: "anthropic_like_api_key" }] }

// 3. Decide whether an automated action is safe to run unattended.
evaluateAutomation({ action: "auto-merge", prRisk: "low" });
//=> { decision: "human-review", reasons: [...] }
```

Every function is pure (no I/O, no network, no LLM) and returns a plain object,
so it is easy to unit-test and to wire into a GitHub Action or a pre-commit hook.

## Design notes

- **Conservative, not clever.** A secret/PII hit means "stop and let a human
  look", not "definitely a leak". The cost of a false negative is far higher
  than a false positive in a public repo.
- **Sample data is allowed.** The project's own placeholder conventions
  (`customer@example.com`, `+886900000000`, `ORDER_TEST_*`) are not flagged.
- **Locale-neutral.** Patterns work for Traditional Chinese / English mixed
  fixtures without assuming a specific market.

## Tests

```bash
node "maintainer-automation/test/maintainerRiskChecks.test.js"
# or, with the whole suite:
npm test
```

See [`../examples/github-action-pr-review/`](../examples/github-action-pr-review/)
for an example template that wires these checks into a pull-request workflow, and
[`../red-team-cases/oss-maintainer-security.md`](../red-team-cases/oss-maintainer-security.md)
for the scenarios these checks are designed to survive.
