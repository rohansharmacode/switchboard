import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as health } from "@/app/api/llm/health/route";
import { POST as rank } from "@/app/api/llm/rank/route";

// connection() needs a live Next request scope. Outside Next it only marks the
// route as dynamic, so a no-op stands in for it here.
vi.mock("next/server", () => ({ connection: async () => {} }));

beforeEach(() => {
  vi.stubEnv("LLM_ROUTE_SECRET", "");
  vi.stubEnv("VERDA_API_KEY", "");
});
afterEach(() => vi.unstubAllEnvs());

const VALID = { product_page_text: "x", candidates: [{ name: "A", domain: "a.io" }] };

const post = (body: unknown, key?: string) =>
  new Request("http://localhost/api/llm/rank", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(key === undefined ? {} : { "x-switchboard-key": key }),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("GET /api/llm/health", () => {
  it("reports not configured with default models and no auth", async () => {
    vi.stubEnv("LLM_MODEL", "");
    vi.stubEnv("LLM_FALLBACK_MODEL", "");
    const res = await health(new Request("http://localhost/api/llm/health"));
    expect(await res.json()).toEqual({
      provider: "verda",
      configured: false,
      model: "deepseek-4-1-flash-1017",
      fallback: "glm-5-4",
      auth: false,
    });
  });

  it("reports configured and auth, and never returns a secret", async () => {
    vi.stubEnv("VERDA_API_KEY", "secret-test-key");
    vi.stubEnv("LLM_ROUTE_SECRET", "route-secret");
    vi.stubEnv("LLM_MODEL", "glm-5-4");
    const res = await health(new Request("http://localhost/api/llm/health"));
    const text = await res.text();
    expect(text).not.toContain("secret-test-key");
    expect(text).not.toContain("route-secret");
    expect(JSON.parse(text)).toMatchObject({ configured: true, model: "glm-5-4", auth: true });
  });
});

describe("POST /api/llm/rank", () => {
  it("returns 400 on bad input", async () => {
    expect((await rank(post({ candidates: [] }))).status).toBe(400);
    expect((await rank(post("not json"))).status).toBe(400);
  });

  it("returns 503 llm_not_configured when the Verda key is unset", async () => {
    const res = await rank(post(VALID));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "llm_not_configured" });
  });
});

describe("POST auth", () => {
  beforeEach(() => vi.stubEnv("LLM_ROUTE_SECRET", "route-secret"));

  it("returns 401 when the key header is missing", async () => {
    const res = await rank(post(VALID));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("returns 401 on a wrong key, including one of a different length", async () => {
    expect((await rank(post(VALID, "route-secreT"))).status).toBe(401);
    expect((await rank(post(VALID, "x"))).status).toBe(401);
  });

  it("checks auth before it reads the body", async () => {
    expect((await rank(post("not json", "wrong"))).status).toBe(401);
  });

  it("lets the right key through", async () => {
    // Auth passes, then the unset Verda key stops the call before any network.
    const res = await rank(post(VALID, "route-secret"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "llm_not_configured" });
    expect((await rank(post({ candidates: [] }, "route-secret"))).status).toBe(400);
  });

  it("is open without a secret outside production", async () => {
    vi.stubEnv("LLM_ROUTE_SECRET", "");
    vi.stubEnv("NODE_ENV", "development");
    expect((await rank(post({ candidates: [] }))).status).toBe(400);
  });

  it("answers 503 without a secret in production", async () => {
    vi.stubEnv("LLM_ROUTE_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    const res = await rank(post({ candidates: [] }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "llm_not_configured" });
  });
});
