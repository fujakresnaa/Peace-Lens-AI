import { lookup } from "node:dns/promises";
import net from "node:net";

export type MetadataFetchStatus =
  | "fetched"
  | "partial"
  | "restricted"
  | "error"
  | "manual";

export interface LinkMetadataResult {
  finalUrl: string;
  title: string | null;
  thumbnailUrl: string | null;
  likesCount: number | null;
  commentsCount: number | null;
  viewsCount: number | null;
  status: Exclude<MetadataFetchStatus, "manual">;
  note: string;
}

const DEFAULT_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; PeaceLensBot/1.0; +https://peacelens.or.id)",
  Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
};

function isPrivateIpAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map((n) => Number(n));
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const clean = ip.toLowerCase().split("%")[0];
    if (clean === "::1" || clean === "::") return true;
    if (clean.startsWith("::ffff:")) {
      const v4Part = clean.slice("::ffff:".length);
      if (net.isIPv4(v4Part)) return isPrivateIpAddress(v4Part);
    }
    if (clean.startsWith("fc") || clean.startsWith("fd") || clean.startsWith("fe80")) {
      return true;
    }
    return false;
  }

  return true;
}

export async function assertSafePublicUrl(
  rawUrl: string,
  options?: { allowPrivateHostForTest?: boolean },
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Format URL tidak valid.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Hanya tautan HTTP atau HTTPS yang diizinkan.");
  }

  if (parsed.username || parsed.password) {
    throw new Error("URL dengan kredensial tersemat tidak diizinkan.");
  }

  if (options?.allowPrivateHostForTest) {
    return parsed;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".")
  ) {
    throw new Error("Host lokal atau internal tidak diizinkan.");
  }

  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error("Alamat IP privat/internal tidak diizinkan.");
    }
    return parsed;
  }

  try {
    const addresses = await lookup(host, { all: true });
    if (addresses.length === 0) {
      throw new Error("Domain tautan tidak ditemukan di DNS.");
    }
    for (const addr of addresses) {
      if (isPrivateIpAddress(addr.address)) {
        throw new Error("Domain mengarah ke jaringan internal yang diblokir.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("jaringan internal")) {
      throw err;
    }
    throw new Error("Domain tautan tidak dapat diselesaikan (DNS gagal).");
  }

  return parsed;
}

export function parseCompactMetricNumber(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!cleaned) return null;

  let multiplier = 1;
  let numText = cleaned;
  if (numText.endsWith("jt")) {
    multiplier = 1_000_000;
    numText = numText.slice(0, -2);
  } else if (numText.endsWith("rb")) {
    multiplier = 1_000;
    numText = numText.slice(0, -2);
  } else if (numText.endsWith("k")) {
    multiplier = 1_000;
    numText = numText.slice(0, -1);
  } else if (numText.endsWith("m")) {
    multiplier = 1_000_000;
    numText = numText.slice(0, -1);
  }

  // Tangani pemisah ribuan vs desimal
  if (/^\d{1,3}([.,]\d{3})+$/.test(numText) && multiplier === 1) {
    numText = numText.replace(/[.,]/g, "");
  } else {
    numText = numText.replace(/,/g, ".");
    const parts = numText.split(".");
    if (parts.length > 2) {
      numText = parts.slice(0, -1).join("") + "." + parts[parts.length - 1];
    }
  }

  const value = Number(numText);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * multiplier);
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function extractMetaMap(html: string): Map<string, string> {
  const map = new Map<string, string>();
  const metaRegex = /<meta\s+([^>]+)>/gi;
  let match: RegExpExecArray | null;

  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const keyMatch = attrs.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const valMatch = attrs.match(/content\s*=\s*["']([^"']*)["']/i);
    if (keyMatch?.[1] && valMatch?.[1] !== undefined) {
      const k = keyMatch[1].toLowerCase().trim();
      if (!map.has(k)) {
        map.set(k, decodeHtmlEntities(valMatch[1].trim()));
      }
    }
  }

  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (titleMatch?.[1] && !map.has("title")) {
    map.set("title", decodeHtmlEntities(titleMatch[1].trim()));
  }

  const imageLinkMatch = html.match(
    /<link[^>]+rel\s*=\s*["']image_src["'][^>]+href\s*=\s*["']([^"']+)["']/i,
  );
  if (imageLinkMatch?.[1]) {
    map.set("image_src", decodeHtmlEntities(imageLinkMatch[1].trim()));
  }

  return map;
}

function extractYoutubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host === "youtu.be") {
    const id = url.pathname.replace(/^\/+/, "").split("/")[0];
    return id && /^[\w-]{6,16}$/.test(id) ? id : null;
  }
  if (host.endsWith("youtube.com")) {
    const vParam = url.searchParams.get("v");
    if (vParam && /^[\w-]{6,16}$/.test(vParam)) return vParam;
    const shortsMatch = url.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{6,16})/);
    if (shortsMatch?.[1]) return shortsMatch[1];
  }
  return null;
}

function resolveOEmbedEndpoint(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  const encoded = encodeURIComponent(url.toString());
  if (host.endsWith("tiktok.com")) {
    return `https://www.tiktok.com/oembed?url=${encoded}`;
  }
  if (host.endsWith("youtube.com") || host === "youtu.be") {
    return `https://www.youtube.com/oembed?url=${encoded}&format=json`;
  }
  if (host === "x.com" || host.endsWith(".x.com") || host.endsWith("twitter.com")) {
    return `https://publish.twitter.com/oembed?omit_script=true&url=${encoded}`;
  }
  if (host.endsWith("reddit.com") || host === "redd.it") {
    return `https://www.reddit.com/oembed?url=${encoded}`;
  }
  return null;
}

export function extractSocialStatsFromHtml(html: string): {
  likesCount: number | null;
  commentsCount: number | null;
  viewsCount: number | null;
  thumbnailUrl: string | null;
  title: string | null;
  isLoginOrBotGate: boolean;
} {
  const metaMap = extractMetaMap(html);
  const title =
    metaMap.get("og:title") ||
    metaMap.get("twitter:title") ||
    metaMap.get("title") ||
    null;

  let thumbnailUrl =
    metaMap.get("og:image:secure_url") ||
    metaMap.get("og:image") ||
    metaMap.get("twitter:image") ||
    metaMap.get("twitter:image:src") ||
    metaMap.get("image_src") ||
    null;

  let likesCount: number | null = null;
  let commentsCount: number | null = null;
  let viewsCount: number | null = null;

  // 1. Parse JSON-LD Schema.org InteractionCounter
  const ldRegex =
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldMatch: RegExpExecArray | null;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(ldMatch[1].trim());
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const obj of items) {
        if (!obj || typeof obj !== "object") continue;
        const rec = obj as Record<string, unknown>;
        if (!thumbnailUrl && typeof rec.thumbnailUrl === "string") {
          thumbnailUrl = rec.thumbnailUrl;
        } else if (!thumbnailUrl && typeof rec.image === "string") {
          thumbnailUrl = rec.image;
        }
        const stats = Array.isArray(rec.interactionStatistic)
          ? rec.interactionStatistic
          : rec.interactionStatistic
            ? [rec.interactionStatistic]
            : [];
        for (const stat of stats) {
          if (!stat || typeof stat !== "object") continue;
          const s = stat as Record<string, unknown>;
          const typeStr = JSON.stringify(s.interactionType ?? "").toLowerCase();
          const countVal = Number(s.userInteractionCount);
          if (!Number.isFinite(countVal) || countVal < 0) continue;
          if (typeStr.includes("like") && likesCount === null) {
            likesCount = Math.round(countVal);
          } else if (typeStr.includes("comment") && commentsCount === null) {
            commentsCount = Math.round(countVal);
          } else if (
            (typeStr.includes("watch") || typeStr.includes("view")) &&
            viewsCount === null
          ) {
            viewsCount = Math.round(countVal);
          }
        }
      }
    } catch {
      // Abaikan JSON-LD yang tidak valid
    }
  }

  // 2. Parse pola meta description standar platform (mis. "1,234 likes, 56 comments")
  const textCandidates = [
    metaMap.get("og:description") ?? "",
    metaMap.get("description") ?? "",
    metaMap.get("twitter:description") ?? "",
  ].filter(Boolean);

  for (const text of textCandidates) {
    if (likesCount === null) {
      const likeMatch = text.match(
        /(\d[\d.,]*(?:\s*(?:jt|rb|k|m))?)\s+(?:likes?|suka)\b/i,
      );
      if (likeMatch?.[1]) {
        likesCount = parseCompactMetricNumber(likeMatch[1]);
      }
    }
    if (commentsCount === null) {
      const commentMatch = text.match(
        /(\d[\d.,]*(?:\s*(?:jt|rb|k|m))?)\s+(?:comments?|komentar)\b/i,
      );
      if (commentMatch?.[1]) {
        commentsCount = parseCompactMetricNumber(commentMatch[1]);
      }
    }
    if (viewsCount === null) {
      const viewMatch = text.match(
        /(\d[\d.,]*(?:\s*(?:jt|rb|k|m))?)\s+(?:views?|tayangan|ditonton)\b/i,
      );
      if (viewMatch?.[1]) {
        viewsCount = parseCompactMetricNumber(viewMatch[1]);
      }
    }
  }

  // 3. Parse field JSON tertanam publik (mis. TikTok diggCount/commentCount atau YouTube likeCount)
  if (likesCount === null) {
    const jsonLike = html.match(
      /"(?:diggCount|likeCount|likes_count)"\s*:\s*"?(\d+)"?/i,
    );
    if (jsonLike?.[1]) likesCount = Number(jsonLike[1]);
  }
  if (commentsCount === null) {
    const jsonComment = html.match(
      /"(?:commentCount|comments_count)"\s*:\s*"?(\d+)"?/i,
    );
    if (jsonComment?.[1]) commentsCount = Number(jsonComment[1]);
  }
  if (viewsCount === null) {
    const jsonViews = html.match(/"(?:playCount|viewCount)"\s*:\s*"?(\d+)"?/i);
    if (jsonViews?.[1]) viewsCount = Number(jsonViews[1]);
  }

  // Deteksi jujur halaman login wall / anti-bot tanpa mencoba melewatinya
  const lowerTitle = (title ?? "").toLowerCase();
  const sampleHtml = html.slice(0, 12000).toLowerCase();
  const isLoginOrBotGate =
    /^(?:login|log in|masuk|sign in)\b/i.test(lowerTitle) ||
    lowerTitle.includes("login • instagram") ||
    lowerTitle.includes("log into facebook") ||
    sampleHtml.includes("verify you are human") ||
    sampleHtml.includes("cf-turnstile") ||
    sampleHtml.includes("g-recaptcha");

  return {
    likesCount,
    commentsCount,
    viewsCount,
    thumbnailUrl,
    title,
    isLoginOrBotGate,
  };
}

export async function inspectPublicationLink(
  rawUrl: string,
  options?: { timeoutMs?: number; allowPrivateHostForTest?: boolean },
): Promise<LinkMetadataResult> {
  const timeoutMs = options?.timeoutMs ?? 5500;
  let validatedUrl: URL;
  try {
    validatedUrl = await assertSafePublicUrl(rawUrl, {
      allowPrivateHostForTest: options?.allowPrivateHostForTest,
    });
  } catch (err) {
    return {
      finalUrl: rawUrl,
      title: null,
      thumbnailUrl: null,
      likesCount: null,
      commentsCount: null,
      viewsCount: null,
      status: "error",
      note: err instanceof Error ? err.message : "URL tautan tidak valid.",
    };
  }

  let title: string | null = null;
  let thumbnailUrl: string | null = null;
  let likesCount: number | null = null;
  let commentsCount: number | null = null;
  let viewsCount: number | null = null;
  let isLoginOrBotGate = false;
  let httpBlockedStatus: number | null = null;
  let finalUrl = validatedUrl.toString();

  // 1. Jika YouTube, siapkan fallback thumbnail standar dari Video ID
  const ytId = extractYoutubeVideoId(validatedUrl);
  if (ytId) {
    thumbnailUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  }

  // 2. Panggil endpoint oEmbed publik resmi (bila bukan mode test lokal atau bila domain cocok)
  const oembedUrl = options?.allowPrivateHostForTest
    ? null
    : resolveOEmbedEndpoint(validatedUrl);
  if (oembedUrl) {
    try {
      const oembedRes = await fetch(oembedUrl, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)),
      });
      if (oembedRes.ok) {
        const data = (await oembedRes.json().catch(() => null)) as {
          title?: string;
          author_name?: string;
          thumbnail_url?: string;
        } | null;
        if (data) {
          if (data.title) title = data.title.slice(0, 240);
          else if (data.author_name) title = data.author_name.slice(0, 160);
          if (data.thumbnail_url) {
            thumbnailUrl = data.thumbnail_url;
          }
        }
      }
    } catch {
      // Lanjutkan ke fetch HTML halaman langsung
    }
  }

  // 3. Jika Reddit URL, coba endpoint JSON publik resminya untuk likes (ups) & num_comments
  if (
    !options?.allowPrivateHostForTest &&
    validatedUrl.hostname.toLowerCase().endsWith("reddit.com")
  ) {
    try {
      const jsonUrl = `${validatedUrl.origin}${validatedUrl.pathname.replace(/\/+$/, "")}.json?raw_json=1`;
      const redditRes = await fetch(jsonUrl, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)),
      });
      if (redditRes.ok) {
        const payload = await redditRes.json().catch(() => null);
        const post = payload?.[0]?.data?.children?.[0]?.data as
          | {
              title?: string;
              ups?: number;
              num_comments?: number;
              thumbnail?: string;
            }
          | undefined;
        if (post) {
          if (post.title) title = title || post.title.slice(0, 240);
          if (typeof post.ups === "number") likesCount = post.ups;
          if (typeof post.num_comments === "number") {
            commentsCount = post.num_comments;
          }
          if (post.thumbnail && post.thumbnail.startsWith("http")) {
            thumbnailUrl = thumbnailUrl || post.thumbnail;
          }
        }
      }
    } catch {
      // Abaikan dan lanjut ke HTML fetch
    }
  }

  // 4. Fetch HTML halaman secara standar (tanpa melewati gerbang anti-bot/login)
  try {
    const htmlRes = await fetch(validatedUrl.toString(), {
      headers: DEFAULT_HEADERS,
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    finalUrl = htmlRes.url || finalUrl;

    if (htmlRes.status === 401 || htmlRes.status === 403 || htmlRes.status === 429) {
      httpBlockedStatus = htmlRes.status;
    } else if (htmlRes.ok) {
      const contentType = (htmlRes.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("text/html") || contentType.includes("xhtml")) {
        const rawHtml = (await htmlRes.text()).slice(0, 400_000);
        const parsed = extractSocialStatsFromHtml(rawHtml);
        isLoginOrBotGate = parsed.isLoginOrBotGate;
        if (parsed.title && !isLoginOrBotGate) {
          title = title || parsed.title.slice(0, 240);
        }
        if (parsed.thumbnailUrl && !isLoginOrBotGate) {
          try {
            const resolvedThumb = new URL(parsed.thumbnailUrl, finalUrl).toString();
            await assertSafePublicUrl(resolvedThumb, {
              allowPrivateHostForTest: options?.allowPrivateHostForTest,
            });
            thumbnailUrl = thumbnailUrl || resolvedThumb;
          } catch {
            // Abaikan URL thumbnail yang tidak aman
          }
        }
        if (likesCount === null) likesCount = parsed.likesCount;
        if (commentsCount === null) commentsCount = parsed.commentsCount;
        if (viewsCount === null) viewsCount = parsed.viewsCount;
      }
    }
  } catch (err) {
    if (!thumbnailUrl && likesCount === null && commentsCount === null) {
      return {
        finalUrl,
        title,
        thumbnailUrl: null,
        likesCount: null,
        commentsCount: null,
        viewsCount: null,
        status: "error",
        note:
          err instanceof Error
            ? `Tautan tidak dapat diambil otomatis (${err.message}). Isi metrik secara manual.`
            : "Tautan gagal diakses otomatis.",
      };
    }
  }

  // Validasi ulang thumbnailUrl yang berasal dari oEmbed/YouTube
  if (thumbnailUrl) {
    try {
      await assertSafePublicUrl(thumbnailUrl, {
        allowPrivateHostForTest: options?.allowPrivateHostForTest,
      });
    } catch {
      thumbnailUrl = null;
    }
  }

  const hasMetrics = likesCount !== null || commentsCount !== null;
  if (hasMetrics && thumbnailUrl) {
    return {
      finalUrl,
      title,
      thumbnailUrl,
      likesCount,
      commentsCount,
      viewsCount,
      status: "fetched",
      note: "Thumbnail dan metrik interaksi berhasil diambil dari metadata publik tautan.",
    };
  }

  if (hasMetrics || thumbnailUrl || title) {
    return {
      finalUrl,
      title,
      thumbnailUrl,
      likesCount,
      commentsCount,
      viewsCount,
      status: hasMetrics ? "fetched" : "partial",
      note: hasMetrics
        ? "Metrik interaksi berhasil diambil dari tautan."
        : isLoginOrBotGate || httpBlockedStatus
          ? "Thumbnail/judul tersedia, tetapi angka suka & komentar dibatasi platform tanpa login. Silakan sesuaikan manual bila perlu."
          : "Thumbnail berhasil diambil, tetapi angka suka & komentar tidak tersedia di metadata publik tautan.",
    };
  }

  return {
    finalUrl,
    title: null,
    thumbnailUrl: null,
    likesCount: null,
    commentsCount: null,
    viewsCount: null,
    status: isLoginOrBotGate || httpBlockedStatus ? "restricted" : "partial",
    note:
      isLoginOrBotGate || httpBlockedStatus
        ? `Platform membatasi akses publik${httpBlockedStatus ? ` (HTTP ${httpBlockedStatus})` : ""}/memerlukan login. Silakan isi angka jangkauan, suka, dan komentar secara manual.`
        : "Metadata OpenGraph/metrik tidak ditemukan pada halaman tautan tersebut.",
  };
}
