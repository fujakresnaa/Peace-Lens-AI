"use client";

import { ExternalLink, Globe, ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function PublicationThumbnail({
  thumbnailUrl,
  platform,
  title,
  href,
  size = "md",
}: {
  thumbnailUrl: string | null | undefined;
  platform: string;
  title?: string | null;
  href?: string;
  size?: "sm" | "md";
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const effectiveUrl = thumbnailUrl?.trim() || "";
  const showImage = Boolean(effectiveUrl) && failedUrl !== effectiveUrl;
  const proxySrc = effectiveUrl
    ? `/api/publications/thumbnail?url=${encodeURIComponent(effectiveUrl)}`
    : "";

  const boxClass =
    size === "sm"
      ? "h-12 w-16 rounded-[8px]"
      : "h-16 w-24 rounded-[8px]";

  const content = (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-muted)]",
        boxClass,
      )}
    >
      {showImage ? (
        // Proxy endpoint internal memerlukan tag <img> native karena URL gambar berasal dari domain media sosial dinamis
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={proxySrc}
          alt={title || `Thumbnail ${platform}`}
          loading="lazy"
          onError={() => setFailedUrl(effectiveUrl)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-0.5 px-1 text-center">
          {effectiveUrl ? (
            <ImageOff size={15} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Globe size={15} strokeWidth={1.5} aria-hidden="true" />
          )}
          <span className="max-w-full truncate font-mono-ui text-[9px] uppercase">
            {platform}
          </span>
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        title={title || href}
        className="group relative inline-flex shrink-0"
      >
        {content}
        <span className="sr-only">{href}</span>
        <ExternalLink
          size={11}
          strokeWidth={1.5}
          aria-hidden="true"
          className="pointer-events-none absolute right-1 bottom-1 rounded-[4px] bg-[var(--bg-card)]/90 p-0.5 text-[var(--text-primary)] opacity-0 transition-[opacity] duration-150 group-hover:opacity-100"
        />
      </a>
    );
  }

  return content;
}
