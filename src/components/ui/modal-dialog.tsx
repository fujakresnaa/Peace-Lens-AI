"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl" | "full";
  headerActions?: ReactNode;
  children: ReactNode;
  dismissible?: boolean;
}

const sizeClasses: Record<NonNullable<ModalDialogProps["size"]>, string> = {
  sm: "max-w-[460px]",
  md: "max-w-[600px]",
  lg: "max-w-[780px]",
  xl: "max-w-[980px]",
  full: "max-w-[1180px]",
};

export function ModalDialog({
  open,
  onClose,
  title,
  description,
  size = "lg",
  headerActions,
  children,
  dismissible = true,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss bagi browser yang belum mendukung atribut HTML closedby="any"
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dismissible) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      if (e.target instanceof Node && dialog.contains(e.target)) {
        return false;
      }
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, [dismissible]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      closedby={dismissible ? "any" : "none"}
      onClose={(e) => {
        if (e.target !== dialogRef.current) return;
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      onCancel={(e) => {
        if (e.target !== dialogRef.current) return;
        if (!dismissible) {
          e.preventDefault();
        }
      }}
      className={cn(
        "ui-modal m-auto w-[calc(100%-24px)] max-h-[calc(100dvh-24px)] rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-card)] p-0 text-[var(--text-primary)] shadow-[0_24px_64px_rgba(0,0,0,0.28)] sm:w-[calc(100%-48px)] sm:max-h-[calc(100dvh-48px)]",
        sizeClasses[size],
      )}
    >
      {open ? (
        <div className="flex max-h-[calc(100dvh-24px)] flex-col sm:max-h-[calc(100dvh-48px)]">
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4 sm:px-6">
            <div className="min-w-0 space-y-1">
              <h1
                id={titleId}
                className="text-lg font-medium tracking-tight text-[var(--text-primary)]"
              >
                {title}
              </h1>
              {description ? (
                <p
                  id={descId}
                  className="text-xs leading-5 text-[var(--text-secondary)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerActions}
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Tutup dialog"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-page)] text-[var(--text-secondary)] transition-[color,background-color,border-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {children}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
