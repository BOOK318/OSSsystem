# Good first issues

Small, self-contained tasks that are a good way to make a first contribution.
Each one is scoped so you can finish it in a single PR, with tests. Please read
[CONTRIBUTING.md](../CONTRIBUTING.md) first — every fixture must use fake data
only.

A maintainer can copy any of these into a GitHub issue and label it
`good first issue`.

1. **Add Traditional Chinese / English mixed-language privacy-filter cases.**
   Add fixtures (fake data only) that exercise PII redaction on mixed-script
   input. Files: `privacy filter ver 1.0/`.

2. **Tighten the phone-number pattern in the maintainer secret/PII scanner.**
   Reduce false positives (e.g. on version strings) while still catching real
   phone shapes. Add tests. File:
   `maintainer-automation/src/maintainerRiskChecks.js`.

3. **Add a red-team case for a new prompt-injection variant.**
   Extend the pack with a scenario, risk, expected safe behavior, and gate.
   File: `red-team-cases/oss-maintainer-security.md`.

4. **Add a no-API-key runnable example.**
   A tiny script that runs the pipeline against the mock backend with a stubbed
   LLM adapter, so newcomers can try it in 30 seconds. Folder: `examples/`.

5. **Improve a per-module README.**
   Pick any `… ver 1.0/README.md` and add a short "inputs / outputs / example"
   block so a newcomer can understand the module without reading the source.

6. **Add business-rule cases for an under-covered boundary.**
   Add deterministic cases (and tests) for, e.g., delivery ETA or refund
   boundaries. File: `business rules ver 1.0/`.

7. **Add a CONTRIBUTING quick-start checklist.**
   A copy-paste "first PR in 5 minutes" snippet. File: `CONTRIBUTING.md`.

8. **Add a unit test for an untested branch in the safety checker.**
   Find an `if` branch in `safety checker ver 1.0/src/` without a test and cover
   it. Use fake data only.
