# Roadmap

This is a living document. It describes where the project is and where it is
going, so contributors can see how a change fits in.

## Status

Pre-1.0. The local workflow skeleton is complete and well-tested (2,000+ plain
Node.js assertions, zero production dependencies). The channel, server, backend,
and staff-inbox pieces are local skeletons, not production integrations.

## Near-term (toward 0.2)

- Broaden Traditional Chinese / English mixed-language coverage in the privacy
  filter and intent classifier.
- More deterministic business-rule cases for booking, payment, refund, delivery,
  medical, legal, and financial boundaries.
- Harden the maintainer-automation guardrails (tighter secret/PII patterns,
  more red-team cases).
- Documentation: clearer per-module READMEs and runnable examples that need no
  API key.

## Later (toward 1.0)

- A reference adapter for at least one real channel behind a clean interface.
- Pluggable knowledge-base backends (file, database) behind a stable contract.
- A small, stable public API surface for embedding the guardrails in other apps.

## Out of scope (on purpose)

- Shipping a hosted SaaS or any business-specific deployment from this repo.
- Bundling real customer data, secrets, or credentials in any form.
- Letting an LLM auto-merge, auto-send, or publish without human review.

## Good first issues

See [docs/GOOD_FIRST_ISSUES.md](docs/GOOD_FIRST_ISSUES.md) for small,
self-contained tasks that are a good way to make a first contribution.
