import { APIError } from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/llm/health/route";
import { runProbe } from "../probe";
import type { VerdaClient } from "../verda";
import { fakeClient, message, toolUse } from "./fake";

// connection() needs a live Next request scope; a no-op stands in for it.
vi.mock("next/server", () => ({ connection: async () => {} }));

// The probe builds its client with createVerdaClient. Swap in the fake here.
const holder = vi.hoisted(() => ({ client: null as VerdaClient | null }));
vi.mock("../verda", async (importOriginal) => {
  const real = await importOriginal<typeof import("../verda")>();
  return {
    ...real,
    createVerdaClient: () => {
      if (!holder.client) throw new Error("test set no fake client");
      return holder.client;
    },
  };
});

const SECRET = "route-secret";
const get = (query = "") => new Request(`http://localhost/api/llm/health${query}`);

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("VERDA_API_KEY", "verda-test-key");
  vi.stubEnv("LLM_ROUTE_SECRET", SECRET);
  vi.stubEnv("LLM_MODEL", "");
  vi.stubEnv("LLM_FALLBACK_MODEL", "");
});
afterEach(() => {
  holder.client = null;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/llm/health?probe", () => {
  it("runs one small call on the primary model with the right secret", async () => {
    const fake = fakeClient([
      message([toolUse("echo", { ok: true })], { input_tokens: 50, output_tokens: 10 }),
    ]);
    holder.client = fake.client;
    const res = await health(get(`?probe=${SECRET}`));
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain("verda-test-key");
    const body = JSON.parse(text);
    expect(body).toMatchObject({ provider: "verda", configured: true, auth: true });
    expect(body.probe).toMatchObject({
      ok: true,
      meta: { provider: "verda", model: "deepseek-4-1-flash-1017", input_tokens: 50, output_tokens: 10 },
    });
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].max_tokens).toBe(1024);
    expect(fake.calls[0].model).toBe("deepseek-4-1-flash-1017");
  });

  it.each([["?probe=wrong"], ["?probe="], [""]])("gives no probe and no call for %j", async (q) => {
    const fake = fakeClient([]);
    holder.client = fake.client;
    const res = await health(get(q));
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body).not.toHaveProperty("probe");
    expect(body.configured).toBe(true);
    expect(fake.calls).toHaveLength(0);
  });

  it("skips the probe when LLM_ROUTE_SECRET is unset", async () => {
    vi.stubEnv("LLM_ROUTE_SECRET", "");
    const fake = fakeClient([]);
    holder.client = fake.client;
    const body = await (await health(get("?probe=anything"))).json();
    expect(body).not.toHaveProperty("probe");
    expect(fake.calls).toHaveLength(0);
  });

  it("skips the probe when VERDA_API_KEY is unset", async () => {
    vi.stubEnv("VERDA_API_KEY", "");
    const fake = fakeClient([]);
    holder.client = fake.client;
    const body = await (await health(get(`?probe=${SECRET}`))).json();
    expect(body).not.toHaveProperty("probe");
    expect(fake.calls).toHaveLength(0);
  });

  it("reports the error code and does not fall back when the call fails", async () => {
    const fake = fakeClient([APIError.generate(503, { error: { type: "x" } }, "fail", new Headers())]);
    holder.client = fake.client;
    const body = await (await health(get(`?probe=${SECRET}`))).json();
    expect(body.probe).toEqual({ ok: false, error: "model_failed" });
    expect(fake.calls).toHaveLength(1);
  });
});

describe("runProbe", () => {
  it("makes one attempt only on a bad tool call", async () => {
    const fake = fakeClient([message([{ type: "text", text: "hi" }])]);
    expect(await runProbe(fake.client)).toEqual({ ok: false, error: "bad_tool_output" });
    expect(fake.calls).toHaveLength(1);
  });

  it("fails when the model echoes ok false", async () => {
    const fake = fakeClient([message([toolUse("echo", { ok: false })])]);
    expect(await runProbe(fake.client)).toEqual({ ok: false, error: "bad_tool_output" });
  });
});
