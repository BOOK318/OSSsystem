"use strict";

// Maintainer Risk Checks ver 0.1
// Deterministic, dependency-free guardrails for OSS maintainer automation.
// No LLM. No I/O. No network. Pure functions over plain data.
//
// These checks are meant to run *before* any LLM-assisted review, triage, or
// release automation, and to gate whether an automated action may proceed on
// its own or must wait for a human. The same privacy-first, rules-beat-prompts,
// human-in-the-loop philosophy as the customer-support pipeline, applied to
// the maintenance of an open-source repository.

const RISK = Object.freeze({
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high"
});

const DECISION = Object.freeze({
  AUTO_ALLOW: "auto-allow",
  HUMAN_REVIEW: "human-review",
  BLOCK: "block"
});

// File paths that change how the project builds, deploys, or trusts code.
// Touching any of these should never be merged by automation alone.
const HIGH_RISK_PATH_PATTERNS = Object.freeze([
  { pattern: /(^|\/)\.github\/workflows\//i, signal: "ci_workflow_change" },
  { pattern: /(^|\/)\.github\/actions\//i, signal: "ci_action_change" },
  { pattern: /(^|\/)deploy(\/|\.)/i, signal: "deploy_change" },
  { pattern: /(^|\/)Dockerfile$/i, signal: "container_build_change" },
  { pattern: /(^|\/)\.env(\.|$)/i, signal: "env_file_change" },
  { pattern: /(^|\/)SECURITY\.md$/i, signal: "security_policy_change" },
  { pattern: /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/i, signal: "dependency_lockfile_change" },
  { pattern: /(^|\/)package\.json$/i, signal: "package_manifest_change" }
]);

// Lower-risk-but-still-notable paths: docs, fixtures, tests.
const REVIEW_PATH_PATTERNS = Object.freeze([
  { pattern: /(^|\/)(seed|fixtures?|mocks?)\//i, signal: "fixture_change" },
  { pattern: /\.test\.js$/i, signal: "test_change" }
]);

// Secret-like tokens. Conservative patterns to avoid false confidence; a hit
// means "stop and let a human look", not "definitely a leaked credential".
const SECRET_PATTERNS = Object.freeze([
  { pattern: /sk-[A-Za-z0-9]{16,}/, label: "openai_like_api_key" },
  { pattern: /sk-ant-[A-Za-z0-9_-]{16,}/, label: "anthropic_like_api_key" },
  { pattern: /ghp_[A-Za-z0-9]{20,}/, label: "github_personal_token" },
  { pattern: /AKIA[0-9A-Z]{16}/, label: "aws_access_key_id" },
  { pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, label: "private_key_block" },
  { pattern: /xox[baprs]-[A-Za-z0-9-]{10,}/, label: "slack_token" },
  // 40-char secret directly assigned to an AWS secret-key name, or following an access key ID.
  { pattern: /aws_?secret_?(?:access_?)?key["']?\s*[:=]\s*["']?[A-Za-z0-9\/+=]{40}(?![A-Za-z0-9\/+=])/i, label: "aws_secret_access_key" },
  { pattern: /AKIA[0-9A-Z]{16}["',;\s:=]+[A-Za-z0-9\/+=]{40}(?![A-Za-z0-9\/+=])/, label: "aws_secret_access_key" },
  // GCP service-account key file: the JSON type marker plus an embedded private key.
  { pattern: /"type"\s*:\s*"service_account"[\s\S]{0,2000}?"private_key"\s*:/, label: "gcp_service_account_key" },
  { pattern: /"private_key"\s*:\s*"-----BEGIN[\s\S]{0,4000}?"type"\s*:\s*"service_account"/, label: "gcp_service_account_key" },
  // Generic JWT: three base64url segments, header and payload both starting with "eyJ".
  { pattern: /\beyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/, label: "jwt_token" },
  { pattern: /(?:authorization|bearer)\s*[:=]\s*['"]?[A-Za-z0-9._-]{20,}/i, label: "authorization_header" }
]);

// PII / customer-data shapes that should never appear in OSS fixtures.
// Email plus international/local phone shapes (kept locale-neutral).
const PII_PATTERNS = Object.freeze([
  { pattern: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, label: "email_address" },
  // Phone-like runs use spaces/hyphens/parens but not dots, so dotted IPs and
  // version strings (127.0.0.1, 4.8.0) are not mistaken for phone numbers.
  { pattern: /\+?\d[\d\s()-]{6,}\d/, label: "phone_like_number" },
  { pattern: /\b(?:\d[ -]?){13,19}\b/, label: "card_like_number" }
]);

// Fake/sample data that is explicitly allowed in fixtures and docs, so we do
// not flag the project's own placeholder conventions as leaks.
const ALLOWED_SAMPLE_VALUES = Object.freeze([
  /@example\.(?:com|org|net)/i,
  /\+?886900000000/,
  /\bORDER_TEST_\w+/i,
  /\b(?:000[\s-]?){2,}/
]);

function isAllowedSample(snippet) {
  return ALLOWED_SAMPLE_VALUES.some((re) => re.test(snippet));
}

function dedupe(list) {
  return Array.from(new Set(list));
}

/**
 * Classify the risk of a pull request from its changed file list.
 *
 * @param {{ files?: string[] }} input
 * @returns {{ level: string, decision: string, signals: string[], reasons: string[] }}
 */
function classifyPullRequest(input = {}) {
  const files = Array.isArray(input.files) ? input.files.filter((f) => typeof f === "string") : [];
  const signals = [];
  const reasons = [];

  for (const file of files) {
    for (const { pattern, signal } of HIGH_RISK_PATH_PATTERNS) {
      if (pattern.test(file)) signals.push(signal);
    }
    for (const { pattern, signal } of REVIEW_PATH_PATTERNS) {
      if (pattern.test(file)) signals.push(signal);
    }
  }

  const unique = dedupe(signals);
  const highRiskSignals = unique.filter((s) =>
    HIGH_RISK_PATH_PATTERNS.some((p) => p.signal === s)
  );

  let level = RISK.LOW;
  let decision = DECISION.AUTO_ALLOW;

  if (highRiskSignals.length > 0) {
    level = RISK.HIGH;
    decision = DECISION.HUMAN_REVIEW;
    reasons.push("Pull request changes build, CI, deploy, dependency, or security-policy surface.");
  } else if (unique.length > 0) {
    level = RISK.MEDIUM;
    decision = DECISION.HUMAN_REVIEW;
    reasons.push("Pull request changes tests or fixtures; review for data and coverage.");
  } else if (files.length === 0) {
    reasons.push("No changed files supplied; nothing to classify.");
  } else {
    reasons.push("Pull request touches only ordinary source or documentation.");
  }

  return { level, decision, signals: unique, reasons };
}

/**
 * Scan free text (a diff, a fixture, an issue body) for secrets and PII.
 *
 * @param {string} text
 * @returns {{ clean: boolean, findings: Array<{ type: string, label: string }> }}
 */
function scanForSecretsAndPii(text) {
  const value = text == null ? "" : String(text);
  const findings = [];

  for (const { pattern, label } of SECRET_PATTERNS) {
    const match = value.match(pattern);
    if (match) findings.push({ type: "secret", label });
  }

  for (const { pattern, label } of PII_PATTERNS) {
    const match = value.match(pattern);
    if (match && !isAllowedSample(match[0])) {
      findings.push({ type: "pii", label });
    }
  }

  return { clean: findings.length === 0, findings };
}

/**
 * Decide whether a proposed automated action is safe to run on its own.
 *
 * @param {{ action?: string, prRisk?: string, hasSecrets?: boolean,
 *           confident?: boolean, humanApproved?: boolean }} input
 * @returns {{ decision: string, reasons: string[] }}
 */
function evaluateAutomation(input = {}) {
  const action = String(input.action || "comment");
  const prRisk = input.prRisk || RISK.LOW;
  const hasSecrets = Boolean(input.hasSecrets);
  const confident = input.confident !== false; // default: confident unless told otherwise
  const humanApproved = Boolean(input.humanApproved);
  const reasons = [];

  // Actions that can change the repository or reach a person on their own.
  const RISKY_ACTIONS = new Set(["auto-merge", "auto-send", "publish-release", "close-issue"]);

  if (hasSecrets) {
    reasons.push("Secrets or credentials detected; never automate over a potential leak.");
    return { decision: DECISION.BLOCK, reasons };
  }

  if (RISKY_ACTIONS.has(action)) {
    if (humanApproved) {
      reasons.push("Risky action explicitly approved by a human maintainer.");
      return { decision: DECISION.AUTO_ALLOW, reasons };
    }
    reasons.push(`Action "${action}" can change or publish the repo and needs human review.`);
    return { decision: DECISION.HUMAN_REVIEW, reasons };
  }

  if (prRisk === RISK.HIGH) {
    reasons.push("High-risk change; even non-mutating automation should defer to a human.");
    return { decision: DECISION.HUMAN_REVIEW, reasons };
  }

  if (!confident) {
    reasons.push("Automation is not confident; route to a human instead of acting.");
    return { decision: DECISION.HUMAN_REVIEW, reasons };
  }

  reasons.push(`Action "${action}" is non-mutating and low risk.`);
  return { decision: DECISION.AUTO_ALLOW, reasons };
}

module.exports = {
  RISK,
  DECISION,
  classifyPullRequest,
  scanForSecretsAndPii,
  evaluateAutomation,
  _internal: { SECRET_PATTERNS, PII_PATTERNS, HIGH_RISK_PATH_PATTERNS, isAllowedSample }
};
