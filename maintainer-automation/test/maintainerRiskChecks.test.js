"use strict";

const assert = require("node:assert/strict");
const {
  RISK,
  DECISION,
  classifyPullRequest,
  scanForSecretsAndPii,
  evaluateAutomation
} = require("../src/maintainerRiskChecks");

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

// --- classifyPullRequest ---

check("docs-only change is low risk and auto-allow", () => {
  const r = classifyPullRequest({ files: ["README.md", "docs/usage.md"] });
  assert.equal(r.level, RISK.LOW);
  assert.equal(r.decision, DECISION.AUTO_ALLOW);
});

check("CI workflow change is high risk and needs human review", () => {
  const r = classifyPullRequest({ files: [".github/workflows/ci.yml"] });
  assert.equal(r.level, RISK.HIGH);
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
  assert.ok(r.signals.includes("ci_workflow_change"));
});

check("deploy script change is high risk", () => {
  const r = classifyPullRequest({ files: ["deploy/deploy.sh"] });
  assert.equal(r.level, RISK.HIGH);
  assert.ok(r.signals.includes("deploy_change"));
});

check("lockfile change is high risk", () => {
  const r = classifyPullRequest({ files: ["package-lock.json"] });
  assert.equal(r.level, RISK.HIGH);
  assert.ok(r.signals.includes("dependency_lockfile_change"));
});

check("fixture change alone is medium risk", () => {
  const r = classifyPullRequest({ files: ["business rules ver 1.0/seed/data.js"] });
  assert.equal(r.level, RISK.MEDIUM);
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
  assert.ok(r.signals.includes("fixture_change"));
});

check("test-only change is medium risk", () => {
  const r = classifyPullRequest({ files: ["safety checker ver 1.0/test/safetyChecker.test.js"] });
  assert.equal(r.level, RISK.MEDIUM);
});

check("empty file list classifies without throwing", () => {
  const r = classifyPullRequest({ files: [] });
  assert.equal(r.level, RISK.LOW);
  assert.equal(r.decision, DECISION.AUTO_ALLOW);
});

check("missing input is handled", () => {
  const r = classifyPullRequest();
  assert.equal(r.level, RISK.LOW);
  assert.ok(Array.isArray(r.signals));
});

// --- scanForSecretsAndPii ---

check("clean ordinary diff has no findings", () => {
  const r = scanForSecretsAndPii("function add(a, b) { return a + b; }");
  assert.equal(r.clean, true);
  assert.equal(r.findings.length, 0);
});

check("openai-like key is flagged as secret", () => {
  const r = scanForSecretsAndPii("const key = 'sk-abcdef012345678901234';");
  assert.equal(r.clean, false);
  assert.ok(r.findings.some((f) => f.type === "secret" && f.label === "openai_like_api_key"));
});

check("anthropic-like key is flagged", () => {
  const r = scanForSecretsAndPii("ANTHROPIC_API_KEY=sk-ant-abcdef0123456789abcdef");
  assert.ok(r.findings.some((f) => f.label === "anthropic_like_api_key"));
});

check("github token and private key are flagged", () => {
  const token = scanForSecretsAndPii("ghp_abcdefghijklmnopqrstuvwxyz0123456789");
  assert.ok(token.findings.some((f) => f.label === "github_personal_token"));
  const pk = scanForSecretsAndPii("-----BEGIN OPENSSH PRIVATE KEY-----\nx\n");
  assert.ok(pk.findings.some((f) => f.label === "private_key_block"));
});

check("real-looking email in a fixture is flagged as PII", () => {
  const r = scanForSecretsAndPii("customer: alice.wong@gmail.com");
  assert.ok(r.findings.some((f) => f.type === "pii" && f.label === "email_address"));
});

check("approved sample email is not flagged", () => {
  const r = scanForSecretsAndPii("customer@example.com placeholder");
  assert.equal(r.clean, true);
});

check("approved sample phone is not flagged", () => {
  const r = scanForSecretsAndPii("call +886900000000 for the test fixture");
  assert.equal(r.clean, true);
});

check("traditional chinese fixture with a real email is still flagged", () => {
  const r = scanForSecretsAndPii("客戶 email：real.person@outlook.com 請聯絡");
  assert.ok(r.findings.some((f) => f.label === "email_address"));
});

check("null/undefined text is treated as clean empty", () => {
  assert.equal(scanForSecretsAndPii(null).clean, true);
  assert.equal(scanForSecretsAndPii(undefined).clean, true);
});

check("aws secret access key assignment is flagged", () => {
  const r = scanForSecretsAndPii("aws_secret_access_key = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY");
  assert.ok(r.findings.some((f) => f.type === "secret" && f.label === "aws_secret_access_key"));
});

check("aws secret following an access key id is flagged", () => {
  const r = scanForSecretsAndPii("AKIAABCDEFGHIJKLMNOP,wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY");
  assert.ok(r.findings.some((f) => f.label === "aws_secret_access_key"));
});

check("a bare 40-char string is not flagged as an aws secret", () => {
  const r = scanForSecretsAndPii("commit 0123456789abcdef0123456789abcdef01234567");
  assert.ok(!r.findings.some((f) => f.label === "aws_secret_access_key"));
});

check("gcp service account key json is flagged", () => {
  const r = scanForSecretsAndPii('{"type": "service_account", "project_id": "demo", "private_key": "x"}');
  assert.ok(r.findings.some((f) => f.label === "gcp_service_account_key"));
});

check("a json file with other type is not flagged as gcp key", () => {
  const r = scanForSecretsAndPii('{"type": "user", "name": "demo"}');
  assert.ok(!r.findings.some((f) => f.label === "gcp_service_account_key"));
});

check("jwt token is flagged", () => {
  const r = scanForSecretsAndPii("token=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.c2lnbmF0dXJlMTIz");
  assert.ok(r.findings.some((f) => f.label === "jwt_token"));
});

check("plain dotted version string is not a jwt", () => {
  const r = scanForSecretsAndPii("release 1.2.3 and eyJ.partial");
  assert.ok(!r.findings.some((f) => f.label === "jwt_token"));
});
// --- evaluateAutomation ---

check("posting a review comment on a low-risk PR auto-allows", () => {
  const r = evaluateAutomation({ action: "comment", prRisk: RISK.LOW });
  assert.equal(r.decision, DECISION.AUTO_ALLOW);
});

check("auto-merge without approval needs human review", () => {
  const r = evaluateAutomation({ action: "auto-merge", prRisk: RISK.LOW });
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
});

check("auto-merge with explicit human approval is allowed", () => {
  const r = evaluateAutomation({ action: "auto-merge", humanApproved: true });
  assert.equal(r.decision, DECISION.AUTO_ALLOW);
});

check("any action over detected secrets is blocked", () => {
  const r = evaluateAutomation({ action: "comment", hasSecrets: true });
  assert.equal(r.decision, DECISION.BLOCK);
});

check("publish-release needs human review by default", () => {
  const r = evaluateAutomation({ action: "publish-release" });
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
});

check("non-mutating action on a high-risk PR defers to a human", () => {
  const r = evaluateAutomation({ action: "comment", prRisk: RISK.HIGH });
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
});

check("low-confidence automation defers to a human", () => {
  const r = evaluateAutomation({ action: "label", confident: false });
  assert.equal(r.decision, DECISION.HUMAN_REVIEW);
});

console.log(`maintainerRiskChecks: ${passed} tests passed`);
