import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildGroqBody, GroqClient, resolveGroqModel } from "../src/lib/ai/llm";

describe("Groq model choice", () => {
  it("replaces models Groq has shut down", () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      assert.equal(resolveGroqModel("llama-3.3-70b-versatile"), "openai/gpt-oss-120b");
      assert.equal(resolveGroqModel("llama-3.1-8b-instant"), "openai/gpt-oss-20b");
    } finally {
      console.warn = warn;
    }
  });
  it("defaults to gpt-oss-120b and leaves other models alone", () => {
    assert.equal(resolveGroqModel(undefined), "openai/gpt-oss-120b");
    assert.equal(resolveGroqModel("  "), "openai/gpt-oss-120b");
    assert.equal(resolveGroqModel("qwen/qwen3.6-27b"), "qwen/qwen3.6-27b");
  });
});

describe("Groq requests", () => {
  const msgs = [{ role: "user" as const, content: "hi" }];
  it("gives gpt-oss room to think, keeps the thinking out of the reply, and asks for JSON", () => {
    const b = buildGroqBody("openai/gpt-oss-120b", msgs, { json: true, maxTokens: 450 }) as Record<string, unknown>;
    assert.equal(b.max_completion_tokens, 1474);
    assert.equal(b.reasoning_effort, "low");
    assert.equal(b.include_reasoning, false);
    assert.equal(b.max_tokens, undefined);
    assert.deepEqual(b.response_format, { type: "json_object" });
  });
  it("uses plain max_tokens for other models", () => {
    const b = buildGroqBody("qwen/qwen3.6-27b", msgs, { maxTokens: 300 }) as Record<string, unknown>;
    assert.equal(b.max_tokens, 300);
    assert.equal(b.reasoning_effort, undefined);
    assert.equal(b.response_format, undefined);
  });
  it("sends the resolved model and returns the reply text", async () => {
    let sent: Record<string, unknown> = {};
    const fake = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"reply":"Hi"}' } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const out = await new GroqClient("key", "openai/gpt-oss-120b", 5000, fake).complete(msgs, { json: true });
    assert.equal(out, '{"reply":"Hi"}');
    assert.equal(sent.model, "openai/gpt-oss-120b");
  });
});
