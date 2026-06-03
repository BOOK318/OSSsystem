#!/usr/bin/env node
"use strict";

// 30-second demo — no API key, no install, no network.
//
// Run from the repo root:
//   node examples/quick-demo.js
//
// This drives the full pipeline with a stubbed LLM adapter (no real model
// call), so you can see how privacy filtering, intent classification,
// business rules, safety checking, and staff handoff work end-to-end using
// only the mock backend.

const { createPipeline } = require("../end-to-end pipeline ver 1.0/src/pipeline");

const stubLlmAdapter = async (_prompt, context) => {
  if (context.decision.action === "handoff") {
    return {
      text:
        "【員工交接】\n" +
        "意圖：" + context.intent.primaryIntent + "\n" +
        "建議下一步：由同事跟進。"
    };
  }
  return {
    text: context.knowledge.bestMatch?.answer || "請問你想了解哪一方面？"
  };
};

const messages = [
  { label: "營業時間查詢 (safe, auto-send)", text: "你們幾點營業？" },
  { label: "要求退款 (risky, staff review)", text: "我要退款" },
  { label: "含 PII 訊息 (privacy filter)", text: "我叫陳大文，電話 0912345678，想預約" },
  { label: "English booking", text: "Can I book a facial for tomorrow?" },
  { label: "Mixed-language complaint", text: "你哋成日唔覆我，I want to complain" }
];

(async () => {
  const pipeline = createPipeline({ llmAdapter: stubLlmAdapter });

  console.log("=== Chinese Support Guardrails — Quick Demo ===\n");
  console.log("No API key needed. All data is fake. Pipeline stages run locally.\n");

  for (const { label, text } of messages) {
    console.log(`--- ${label} ---`);
    console.log(`Input:  ${text}`);
    try {
      const r = await pipeline.runMessage({
        channel: "website",
        businessId: "restaurant_demo",
        sessionId: "demo-" + Date.now(),
        text
      });
      console.log(`Intent: ${r.intent?.primaryIntent || "—"}`);
      console.log(`Action: ${r.decision?.action || "—"}`);
      console.log(`Safety: ${r.safety?.verdict || "—"}`);
      console.log(`Status: ${r.finalStatus}`);
      if (r.privacy?.redactedText && r.privacy.redactedText !== text) {
        console.log(`PII:    redacted → "${r.privacy.redactedText}"`);
      }
      const reply = r.outbound?.payload?.text || r.draft?.text;
      if (reply) console.log(`Reply:  ${reply.split("\n")[0]}…`);
    } catch (err) {
      console.log(`Error:  ${err.message}`);
    }
    console.log();
  }

  console.log("Done. See README.md for the full architecture and how to contribute.");
})();
