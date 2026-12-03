import { APIConnectionTimeoutError, APIError } from "@anthropic-ai/sdk";
import type Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  LlmError,
  LlmNotConfiguredError,
  callTool,
  costMicroUsd,
  createVerdaClient,
  formatMicroUsd,
} from "../verda";
import { fakeClient, message, toolUse } from "./fake";

const tool: Anthropic.Tool = {
  name: "echo",
  description: "Echo a value",
  input_schema: { type: "object", properties: { value: { type: "string" } }, required: ["value"] },
};
const schema = z.object({ value: z.string() });
const run = (client: ReturnType<typeof fakeClient>["client"]) =>
  callTool({ system: "Test.", user: "Hi", tool, schema, client });

const status = (code: number) => APIError.generate(code, { error: { type: "x" } }, "fail", new Headers());

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("LLM_MODEL", "");
  vi.stubEnv("LLM_FALLBACK_MODEL", "");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("callTool", () => {
  it("streams with finalMessage and sends the Verda request shape", async () => {
    const fake = fakeClient([message([toolUse("echo", { value: "a" })])]);
    const res = await run(fake.client);
    expect(res.data).toEqual({ value: "a" });
    expect(fake.finalMessageCalls()).toBe(1);
    const p = fake.calls[0];
    expect(p.model).toBe("deepseek-4-1-flash-1017");
    expect(p.max_tokens).toBe(8192);
    expect(p.tool_choice).toEqual({ type: "auto" });
    expect(p.system).toContain("Answer only by calling the echo tool.");
    expect(p.tools).toEqual([tool]);
  });

  it("disables thinking for DeepSeek and sends no thinking for GLM", async () => {
    const fake = fakeClient([status(503), message([toolUse("echo", { value: "a" })])]);
    await run(fake.client);
    expect(fake.calls[0].thinking).toEqual({ type: "disabled" });
    expect(fake.calls[1].model).toBe("glm-5-4");
    expect("thinking" in fake.calls[1]).toBe(false);
  });

  it("falls back on 503 and reports the fallback model", async () => {
    const fake = fakeClient([status(503), message([toolUse("echo", { value: "b" })])]);
    const res = await run(fake.client);
    expect(res.data.value).toBe("b");
    expect(res.meta.model).toBe("glm-5-4");
  });

  it.each([429, 500, 529])("falls back on %i", async (code) => {
    const fake = fakeClient([status(code), message([toolUse("echo", { value: "b" })])]);
    await run(fake.client);
    expect(fake.calls).toHaveLength(2);
  });

  it("falls back on timeout", async () => {
    const fake = fakeClient([new APIConnectionTimeoutError(), message([toolUse("echo", { value: "b" })])]);
    expect((await run(fake.client)).meta.model).toBe("glm-5-4");
  });

  it("does not fall back on 400", async () => {
    const fake = fakeClient([status(400)]);
    await expect(run(fake.client)).rejects.toMatchObject({ code: "model_failed" });
    expect(fake.calls).toHaveLength(1);
  });

  it("throws model_failed when the fallback also fails", async () => {
    const fake = fakeClient([status(503), status(503)]);
    await expect(run(fake.client)).rejects.toBeInstanceOf(LlmError);
  });

  it("honours LLM_MODEL and LLM_FALLBACK_MODEL", async () => {
    vi.stubEnv("LLM_MODEL", "glm-5-4");
    vi.stubEnv("LLM_FALLBACK_MODEL", "deepseek-4-1-flash-1017");
    const fake = fakeClient([status(529), message([toolUse("echo", { value: "c" })])]);
    await run(fake.client);
    expect(fake.calls.map((c) => c.model)).toEqual(["glm-5-4", "deepseek-4-1-flash-1017"]);
  });

  it("skips thinking and text blocks and reads the tool call", async () => {
    const fake = fakeClient([
      message([
        { type: "thinking", thinking: "hmm", signature: "" },
        { type: "text", text: "Sure." },
        toolUse("echo", { value: "d" }),
      ]),
    ]);
    expect((await run(fake.client)).data.value).toBe("d");
  });

  it("retries once on a bad tool input, then succeeds and sums usage", async () => {
    const fake = fakeClient([
      message([toolUse("echo", { value: 1 })], { input_tokens: 1000, output_tokens: 100 }),
      message([toolUse("echo", { value: "ok" })], { input_tokens: 1000, output_tokens: 100 }),
    ]);
    const res = await run(fake.client);
    expect(res.data.value).toBe("ok");
    expect(res.meta.input_tokens).toBe(2000);
    expect(res.meta.output_tokens).toBe(200);
    // 2000 * 0.075 + 200 * 0.30 = 210 micro-USD
    expect(res.meta.cost_usd).toBe("0.000210");
  });

  it("throws bad_tool_output after a missing then a bad tool call", async () => {
    const fake = fakeClient([
      message([{ type: "text", text: "No tool for you." }]),
      message([toolUse("echo", { wrong: true })]),
    ]);
    await expect(run(fake.client)).rejects.toMatchObject({ code: "bad_tool_output" });
    expect(fake.calls).toHaveLength(2);
  });

  it("returns full meta", async () => {
    const fake = fakeClient([
      message([toolUse("echo", { value: "a" })], {
        input_tokens: 5890,
        output_tokens: 742,
        cache_read_input_tokens: 4100,
      }),
    ]);
    const { meta } = await run(fake.client);
    // 5890 * 0.075 + 4100 * 0.003 + 742 * 0.30 = 441.75 + 12.3 + 222.6 = 676.65
    expect(meta).toMatchObject({
      provider: "verda",
      model: "deepseek-4-1-flash-1017",
      region: "DE",
      input_tokens: 5890,
      output_tokens: 742,
      cache_read_tokens: 4100,
      cost_usd: "0.000677",
    });
    expect(meta.latency_ms).toBeGreaterThanOrEqual(0);
  });
});

describe("cost math", () => {
  const u = (i: number, o: number, c = 0) => ({ input_tokens: i, output_tokens: o, cache_read_tokens: c });

  it("prices DeepSeek Flash and GLM 5.4", () => {
    expect(formatMicroUsd(costMicroUsd("deepseek-4-1-flash-1017", u(6000, 800))!)).toBe("0.000690");
    expect(formatMicroUsd(costMicroUsd("glm-5-4", u(6000, 800))!)).toBe("0.008344");
    expect(formatMicroUsd(costMicroUsd("glm-5-4", u(0, 1_000_000))!)).toBe("3.080000");
  });

  it("rounds half up to whole micro-USD", () => {
    expect(costMicroUsd("deepseek-4-1-flash-1017", u(6, 0))).toBe(0); // 0.45
    expect(costMicroUsd("deepseek-4-1-flash-1017", u(7, 0))).toBe(1); // 0.525
  });

  it("charges cache reads at the cache-read price", () => {
    // 1M cache reads: 0.003 USD on DeepSeek Flash, 0.182 USD on GLM 5.4.
    expect(costMicroUsd("deepseek-4-1-flash-1017", u(0, 0, 1_000_000))).toBe(3_000);
    expect(costMicroUsd("glm-5-4", u(0, 0, 1_000_000))).toBe(182_000);
  });

  it("does not count cache reads twice", () => {
    // input_tokens excludes cache reads, so each count is priced once:
    // 1890 * 0.075 + 4000 * 0.003 + 742 * 0.30 = 141.75 + 12 + 222.6 = 376.35
    expect(costMicroUsd("deepseek-4-1-flash-1017", u(1890, 742, 4000))).toBe(376);
    // GLM: 1890 * 0.98 + 4000 * 0.182 + 742 * 3.08 = 1852.2 + 728 + 2285.36 = 4865.56
    expect(costMicroUsd("glm-5-4", u(1890, 742, 4000))).toBe(4866);
  });

  it("returns null for a model without a price", () => {
    expect(costMicroUsd("unknown-model", u(10, 10))).toBeNull();
  });
});

describe("createVerdaClient", () => {
  it("throws a clear error when VERDA_API_KEY is missing", async () => {
    vi.stubEnv("VERDA_API_KEY", "");
    expect(() => createVerdaClient()).toThrow(LlmNotConfiguredError);
    await expect(callTool({ system: "", user: "", tool, schema })).rejects.toThrow("VERDA_API_KEY is not set");
  });

  it("sends the key as x-api-key to the Verda base URL", async () => {
    let url = "";
    let headers = new Headers();
    const fetchSpy = (async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      headers = new Headers(init?.headers);
      return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error" } }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const client = createVerdaClient("test-key", { fetch: fetchSpy });
    await expect(
      client.messages.stream({ model: "m", max_tokens: 1, messages: [{ role: "user", content: "x" }] }).finalMessage(),
    ).rejects.toThrow();
    expect(url).toBe("https://inference.verda.com/v1/messages");
    expect(headers.get("x-api-key")).toBe("test-key");
    expect(headers.get("authorization")).toBeNull();
  });
});
