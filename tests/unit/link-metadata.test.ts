import http from "node:http";
import { describe, expect, it } from "vitest";
import {
  assertSafePublicUrl,
  extractSocialStatsFromHtml,
  inspectPublicationLink,
  parseCompactMetricNumber,
} from "@/lib/link-metadata";

describe("Link Metadata Extractor & SSRF Guard", () => {
  it("memblokir host lokal, privat, dan skema non-http pada validator SSRF", async () => {
    await expect(assertSafePublicUrl("http://localhost:3000/x")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://127.0.0.1/test")).rejects.toThrow();
    await expect(
      assertSafePublicUrl("http://169.254.169.254/latest/meta-data"),
    ).rejects.toThrow();
    await expect(assertSafePublicUrl("http://10.0.0.5/secret")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://[::1]:8080/")).rejects.toThrow();
    await expect(assertSafePublicUrl("file:///etc/passwd")).rejects.toThrow();
  });

  it("mem-parse angka kompak metrik sosial (K, M, rb, jt, ribuan)", () => {
    expect(parseCompactMetricNumber("1,234")).toBe(1234);
    expect(parseCompactMetricNumber("1.2K")).toBe(1200);
    expect(parseCompactMetricNumber("3,5 rb")).toBe(3500);
    expect(parseCompactMetricNumber("2.1M")).toBe(2_100_000);
  });

  it("mengekstrak thumbnail, likes, dan comments dari OpenGraph dan JSON-LD serta mendeteksi login wall", () => {
    const htmlOg = `
      <html>
        <head>
          <meta property="og:title" content="Postingan Damai Cirebon" />
          <meta property="og:image" content="https://cdn.example.org/thumb.jpg" />
          <meta property="og:description" content="1,420 likes, 87 comments - @lsm_cirebon: Mari jaga kerukunan warga." />
        </head>
      </html>
    `;
    const ogRes = extractSocialStatsFromHtml(htmlOg);
    expect(ogRes.title).toBe("Postingan Damai Cirebon");
    expect(ogRes.thumbnailUrl).toBe("https://cdn.example.org/thumb.jpg");
    expect(ogRes.likesCount).toBe(1420);
    expect(ogRes.commentsCount).toBe(87);
    expect(ogRes.isLoginOrBotGate).toBe(false);

    const htmlLd = `
      <html>
        <head>
          <title>Video Dialog Warga</title>
          <script type="application/ld+json">
            {
              "@type": "VideoObject",
              "thumbnailUrl": "https://cdn.example.org/vid.png",
              "interactionStatistic": [
                { "interactionType": "https://schema.org/LikeAction", "userInteractionCount": 315 },
                { "interactionType": "https://schema.org/CommentAction", "userInteractionCount": 42 },
                { "interactionType": "https://schema.org/WatchAction", "userInteractionCount": 5400 }
              ]
            }
          </script>
        </head>
      </html>
    `;
    const ldRes = extractSocialStatsFromHtml(htmlLd);
    expect(ldRes.thumbnailUrl).toBe("https://cdn.example.org/vid.png");
    expect(ldRes.likesCount).toBe(315);
    expect(ldRes.commentsCount).toBe(42);
    expect(ldRes.viewsCount).toBe(5400);

    const loginWall = `<html><head><title>Login • Instagram</title></head></html>`;
    expect(extractSocialStatsFromHtml(loginWall).isLoginOrBotGate).toBe(true);
  });

  it("mengambil thumbnail dan metrik dari server HTTP publik simulasi", async () => {
    const server = http.createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(`
        <html>
          <head>
            <meta property="og:title" content="Kampanye Toleransi Cirebon" />
            <meta property="og:image" content="/assets/poster.jpg" />
            <meta name="description" content="2.5K likes, 134 comments - Kampanye damai." />
          </head>
        </html>
      `);
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address() as { port: number };
    try {
      const result = await inspectPublicationLink(
        `http://127.0.0.1:${addr.port}/post/123`,
        { allowPrivateHostForTest: true },
      );
      expect(result.status).toBe("fetched");
      expect(result.title).toBe("Kampanye Toleransi Cirebon");
      expect(result.thumbnailUrl).toBe(
        `http://127.0.0.1:${addr.port}/assets/poster.jpg`,
      );
      expect(result.likesCount).toBe(2500);
      expect(result.commentsCount).toBe(134);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
