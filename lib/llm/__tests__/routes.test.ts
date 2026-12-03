import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/llm/health/route";
import { POST as rank } from "@/app/api/llm/rank/route";

// connection() needs a live Next request scope. Outside Next it only marks the
// route as dynamic, so a no-op stands in for it here.
vi.mock("next/server", () => ({ connection: async () => {} }));

afterEach(() => vi.unstubAllEnvs());

const post = (body: unknown) =>
  new Request("http://localhost/api/llm/rank", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("GET /api/llm/health", () => {
  it("reports not configured with default models", async () => {
    vi.stubEnv("VERDA_API_KEY", "");
    vi.stubEnv("LLM_MODEL", "");
    vi.stubEnv("LLM_FALLBACK_MODEL", "");
    const res = await health();
    expect(await res.json()).toEqual({
      provider: "verda",
      configured: false,
      model: "deepseek-4-1-flash-1017",
      fallback: "glm-5-4",
    });
  });

  it("reports configured and never returns the key", async () => {
    vi.stubEnv("VERDA_API_KEY", "secret-test-key");
    vi.stubEnv("LLM_MODEL", "glm-5-4");
    const res = await health();
    const text = await res.text();
    expect(text).not.toContain("secret-test-key");
    expect(JSON.parse(text)).toMatchObject({ configured: true, model: "glm-5-4" });
  });
});

describe("POST /api/llm/rank", () => {
  it("returns 400 on bad input", async () => {
    expect((await rank(post({ candidates: [] }))).status).toBe(400);
    expect((await rank(post("not json"))).status).toBe(400);
  });

  it("returns 503 llm_not_configured when the key is unset", async () => {
    vi.stubEnv("VERDA_API_KEY", "");
    const res = await rank(post({ product_page_text: "x", candidates: [{ name: "A", domain: "a.io" }] }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "llm_not_configured" });
  });
});
