"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useI18n } from "@/components/layout/i18n-provider";
import {
  filterSelectOptions,
  shouldShowSelectSearch,
  type SelectOption,
} from "@/lib/select-options";
import { cn } from "@/lib/utils";

export type { SelectOption };

export interface SelectBoxProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  className?: string;
  buttonClassName?: string;
  searchable?: boolean | "auto";
  searchThreshold?: number;
  searchPlaceholder?: string;
  emptyText?: string;
  size?: "sm" | "md";
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: "bottom" | "top";
}

function supportsPopover(): boolean {
  return (
    typeof HTMLElement !== "undefined" &&
    Object.hasOwn(HTMLElement.prototype, "popover")
  );
}

export function SelectBox({
  id,
  name,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  required = false,
  ariaLabel,
  ariaLabelledBy,
  className,
  buttonClassName,
  searchable = "auto",
  searchThreshold = 6,
  searchPlaceholder,
  emptyText,
  size = "md",
}: SelectBoxProps) {
  const { locale } = useI18n();
  const autoId = useId();
  const triggerId = id || `select-${autoId}`;
  const listboxId = `listbox-${autoId}`;
  const panelId = `select-panel-${autoId}`;

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const popoverMode = typeof window !== "undefined" && supportsPopover();

  const showSearch = shouldShowSelectSearch(
    searchable,
    options.length,
    searchThreshold,
  );

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!showSearch) return options;
    return filterSelectOptions(options, searchQuery);
  }, [options, searchQuery, showSearch]);

  const computeCoords = useCallback((): MenuCoords | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    // Tutup otomatis jika pemicu keluar dari viewport saat container digulir
    if (rect.bottom < 0 || rect.top > viewportH) {
      return null;
    }

    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const estimatedNeed = showSearch ? 260 : 210;
    const placeAbove = spaceBelow < estimatedNeed && spaceAbove > spaceBelow;

    const maxListHeight = Math.max(
      140,
      Math.min(280, (placeAbove ? spaceAbove : spaceBelow) - (showSearch ? 56 : 16)),
    );
    const width = Math.min(Math.max(rect.width, 220), viewportW - 16);
    const left = Math.max(8, Math.min(rect.left, viewportW - width - 8));

    return {
      top: placeAbove ? Math.max(8, rect.top - 6) : Math.min(viewportH - 8, rect.bottom + 6),
      left,
      width,
      maxHeight: maxListHeight,
      placement: placeAbove ? "top" : "bottom",
    };
  }, [showSearch]);

  const closeMenu = useCallback((restoreFocus = false) => {
    const panel = panelRef.current;
    if (panel && popoverMode) {
      try {
        if (panel.matches(":popover-open")) {
          panel.hidePopover();
        }
      } catch {
        // Abaikan jika status popover sudah tertutup
      }
    }
    setOpen(false);
    setSearchQuery("");
    if (restoreFocus) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, [popoverMode]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    const nextCoords = computeCoords();
    if (!nextCoords) return;

    setCoords(nextCoords);
    setSearchQuery("");
    const activeIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value && !o.disabled),
    );
    setHighlightedIndex(activeIdx);
    setOpen(true);

    const panel = panelRef.current;
    if (panel && popoverMode) {
      requestAnimationFrame(() => {
        try {
          if (!panel.matches(":popover-open")) {
            panel.showPopover();
          }
        } catch {
          // Abaikan error transien DOM saat unmount
        }
        if (showSearch) {
          searchInputRef.current?.focus();
        } else {
          optionRefs.current[activeIdx]?.focus();
        }
      });
    } else if (showSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [computeCoords, disabled, options, popoverMode, showSearch, value]);

  const selectOption = useCallback(
    (option: SelectOption) => {
      if (option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [closeMenu, onChange],
  );

  // Sinkronisasi native popover light-dismiss (klik luar / Escape pada browser modern)
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || !popoverMode) return;

    const handleToggle = (event: Event) => {
      const toggleEvent = event as ToggleEvent;
      if (toggleEvent.newState === "closed") {
        setOpen(false);
        setSearchQuery("");
      }
    };

    panel.addEventListener("toggle", handleToggle);
    return () => panel.removeEventListener("toggle", handleToggle);
  }, [popoverMode]);

  // Reposisi mengikuti scroll container (termasuk ModalDialog) & resize viewport
  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    const updatePosition = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const next = computeCoords();
        if (!next) {
          closeMenu(false);
          return;
        }
        setCoords(next);
      });
    };

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, computeCoords, closeMenu]);

  // Fallback klik luar & Escape jika Popover API belum tersedia
  useEffect(() => {
    if (!open || popoverMode) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !rootRef.current?.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        closeMenu(false);
      }
    };
    const handleKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeMenu(true);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, popoverMode, closeMenu]);

  function moveHighlight(delta: number) {
    if (filteredOptions.length === 0) return;
    let next = highlightedIndex;
    for (let step = 0; step < filteredOptions.length; step++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next]?.disabled) {
        setHighlightedIndex(next);
        optionRefs.current[next]?.scrollIntoView({ block: "nearest" });
        if (!showSearch) {
          optionRefs.current[next]?.focus();
        }
        break;
      }
    }
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === " " ||
      event.key === "Enter"
    ) {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (event.key === "ArrowDown") {
        moveHighlight(1);
      } else if (event.key === "ArrowUp") {
        moveHighlight(-1);
      }
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveHighlight(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveHighlight(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = filteredOptions.findIndex((o) => !o.disabled);
      if (first >= 0) {
        setHighlightedIndex(first);
        optionRefs.current[first]?.scrollIntoView({ block: "nearest" });
      }
    } else if (event.key === "End") {
      event.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i]?.disabled) {
          setHighlightedIndex(i);
          optionRefs.current[i]?.scrollIntoView({ block: "nearest" });
          break;
        }
      }
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      const target = filteredOptions[highlightedIndex];
      if (target && !target.disabled) {
        event.preventDefault();
        selectOption(target);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu(true);
    } else if (event.key === "Tab") {
      closeMenu(false);
    }
  }

  const resolvedPlaceholder =
    placeholder ?? (locale === "en" ? "Select option..." : "Pilih opsi...");
  const resolvedSearchPlaceholder =
    searchPlaceholder ??
    (locale === "en" ? "Search options..." : "Cari opsi...");
  const resolvedEmptyText =
    emptyText ??
    (locale === "en" ? "No matching options." : "Tidak ada opsi yang cocok.");

  const safeHighlightIndex =
    highlightedIndex >= 0 && highlightedIndex < filteredOptions.length
      ? highlightedIndex
      : 0;
  const activeOption = filteredOptions[safeHighlightIndex];

  return (
    <div ref={rootRef} className={cn("relative w-full min-w-0", className)}>
      {name ? <input type="hidden" name={name} value={value} /> : null}

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-required={required || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-activedescendant={
          open && activeOption ? `${panelId}-opt-${safeHighlightIndex}` : undefined
        }
        disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "flex w-full items-center justify-between gap-2.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-left text-sm text-[var(--text-primary)] transition-[border-color,background-color] duration-150 ease-[var(--ease-ui)] hover:border-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:bg-[var(--bg-raised)] disabled:opacity-75 cursor-pointer",
          size === "sm" ? "min-h-10 py-1.5" : "min-h-[44px] py-2",
          open && "border-[var(--accent)]",
          buttonClassName,
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            !selectedOption && "text-[var(--text-muted)]",
          )}
        >
          {selectedOption ? selectedOption.label : resolvedPlaceholder}
        </span>
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          aria-hidden="true"
          className={cn(
            "shrink-0 text-[var(--text-muted)] transition-transform duration-150 ease-[var(--ease-ui)]",
            open && "rotate-180 text-[var(--accent)]",
          )}
        />
      </button>

      {/* Panel Daftar Pilihan — dirender di Top Layer lewat Popover API saat didukung */}
      <div
        ref={panelRef}
        id={panelId}
        {...(popoverMode ? { popover: "auto" as const } : {})}
        onKeyDown={handleMenuKeyDown}
        style={
          coords
            ? {
                position: "fixed",
                inset: "auto",
                margin: 0,
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                width: `${coords.width}px`,
                transform:
                  coords.placement === "top" ? "translateY(-100%)" : undefined,
              }
            : undefined
        }
        className={cn(
          "ui-select-popover z-[9999] overflow-hidden rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)] shadow-[0_14px_36px_rgba(0,0,0,0.22)]",
          !popoverMode && (open ? "block" : "hidden"),
        )}
      >
        {open ? (
          <>
            {showSearch ? (
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-deepest)] p-2">
                <div className="relative flex items-center">
                  <Search
                    size={14}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 text-[var(--text-muted)]"
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    role="searchbox"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder={resolvedSearchPlaceholder}
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-label={resolvedSearchPlaceholder}
                    className="h-9 w-full rounded-[7px] border border-[var(--border-hairline)] bg-[var(--bg-card)] pl-8 pr-7 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setHighlightedIndex(0);
                        searchInputRef.current?.focus();
                      }}
                      aria-label={locale === "en" ? "Clear search" : "Hapus pencarian"}
                      className="absolute right-1.5 inline-flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X size={13} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {searchQuery.trim() ? (
                  <p className="mt-1 px-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                    {filteredOptions.length} / {options.length}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div
              id={listboxId}
              role="listbox"
              aria-labelledby={ariaLabelledBy ?? triggerId}
              style={{ maxHeight: coords ? `${coords.maxHeight}px` : "260px" }}
              className="overflow-y-auto overscroll-contain p-1.5"
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                  {resolvedEmptyText}
                </div>
              ) : (
                filteredOptions.map((option, idx) => {
                  const selected = option.value === value;
                  const highlighted = idx === safeHighlightIndex;
                  return (
                    <button
                      key={`${option.value}-${idx}`}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${panelId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={option.disabled}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => selectOption(option)}
                      className={cn(
                        "flex min-h-[38px] w-full items-start justify-between gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-sm transition-colors duration-100",
                        option.disabled
                          ? "cursor-not-allowed opacity-45"
                          : "cursor-pointer",
                        highlighted && !option.disabled
                          ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                          : "text-[var(--text-secondary)]",
                        selected && "font-medium text-[var(--text-primary)]",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block break-words leading-5">
                          {option.label}
                        </span>
                        {option.description ? (
                          <span className="mt-0.5 block text-xs leading-4 text-[var(--text-muted)]">
                            {option.description}
                          </span>
                        ) : null}
                      </span>
                      <span className="flex h-5 w-4 shrink-0 items-center justify-center">
                        {selected ? (
                          <Check
                            size={15}
                            strokeWidth={1.75}
                            className="text-[var(--accent)]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
