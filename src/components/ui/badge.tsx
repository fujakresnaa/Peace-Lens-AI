import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeTone = "neutral" | "accent" | "positive" | "warning" | "danger";

const toneClasses: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--bg-raised)] text-[var(--text-secondary)] border-[var(--border-hairline)]",
  accent:
    "bg-[var(--accent-tint)] text-[var(--accent)] border-transparent",
  positive:
    "bg-[var(--positive-tint)] text-[var(--positive)] border-transparent",
  warning:
    "bg-[var(--warning-tint)] text-[var(--warning)] border-transparent",
  danger:
    "bg-[var(--danger-tint)] text-[var(--danger)] border-transparent",
};

export function Badge({
  tone = "neutral",
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-xs font-medium leading-4",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
