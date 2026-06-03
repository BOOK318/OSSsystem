// Example template — deterministic PR guardrail runner.
//
// Runs the dependency-free maintainer risk checks over the files changed in a
// pull request. Exits non-zero (failing the job) when a diff contains secrets
// or PII, so the optional LLM step never runs over a leak. Risk classification
// is printed for the maintainer; high-risk PRs are flagged for human review but
// do not, by themselves, fail the build.
//
// No real keys, no model calls, no network. Pure local checks.

import { execSync } from "node:child_process";
import { readFileSync, existsSync, statSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// In a vendoring repo, copy maintainer-automation/src/maintainerRiskChecks.js
// and update this path.
const {
  classifyPullRequest,
  scanForSecretsAndPii
} = require("../../maintainer-automation/src/maintainerRiskChecks.js");

function changedFiles() {
  // In CI on a pull request, scan exactly the PR diff. Locally (no base ref),
  // scan only working-tree changes so a try-out does not re-scan history.
  const range = process.env.GITHUB_BASE_REF
    ? `origin/${process.env.GITHUB_BASE_REF}...HEAD`
    : "HEAD";
  try {
    const out = execSync(`git diff --name-only ${range}`, { encoding: "utf8" });
    return out.split("\n").map((s) => s.trim()).filter(Boolean);
  } catch {
    return []; // base ref not available (shallow clone, first commit)
  }
}

const files = changedFiles();
const risk = classifyPullRequest({ files });

console.log(`PR risk: ${risk.level} (${risk.decision})`);
for (const reason of risk.reasons) console.log(`  - ${reason}`);
if (risk.signals.length) console.log(`  signals: ${risk.signals.join(", ")}`);

let leaks = 0;
for (const file of files) {
  if (!existsSync(file) || statSync(file).isDirectory()) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // binary or unreadable
  }
  const scan = scanForSecretsAndPii(text);
  if (!scan.clean) {
    leaks += 1;
    const labels = scan.findings.map((f) => `${f.type}:${f.label}`).join(", ");
    console.error(`LEAK in ${file} -> ${labels}`);
  }
}

if (leaks > 0) {
  console.error(`\nBlocked: ${leaks} file(s) contain secrets or PII. Do not run automation over a leak.`);
  process.exit(1);
}

console.log("\nDeterministic gate passed: no secrets or PII detected.");
