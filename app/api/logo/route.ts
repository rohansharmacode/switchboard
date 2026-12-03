// Server side logo proxy. The browser asks this app, not Google, so logos load
// behind ad blockers and the visitor's IP never reaches a third party.
// Tries each source in order and caches the first image for a day.

const HOST = /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;

const sources = (host: string) => [
  `https://www.google.com/s2/favicons?domain=${host}&sz=128`,
  `https://icons.duckduckgo.com/ip3/${host}.ico`,
  `https://${host}/apple-touch-icon.png`,
  `https://${host}/favicon.ico`,
];

export async function GET(req: Request) {
  const host = (new URL(req.url).searchParams.get("domain") ?? "").toLowerCase();
  if (!HOST.test(host) || host.endsWith(".example.com") || host === "example.com") {
    return new Response(null, { status: 404 });
  }
  for (const url of sources(host)) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2500), next: { revalidate: 86_400 } });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !type.startsWith("image/")) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength < 100) continue; // blank placeholder icons
      return new Response(body, {
        headers: { "content-type": type, "cache-control": "public, max-age=86400, s-maxage=604800, immutable" },
      });
    } catch {
      // try the next source
    }
  }
  return new Response(null, { status: 404, headers: { "cache-control": "public, max-age=3600" } });
}
