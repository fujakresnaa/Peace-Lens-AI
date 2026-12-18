export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  keywords?: string;
  disabled?: boolean;
}

export function shouldShowSelectSearch(
  searchable: boolean | "auto" = "auto",
  optionCount: number,
  searchThreshold = 6,
): boolean {
  if (searchable === true) return true;
  if (searchable === false) return false;
  return optionCount >= searchThreshold;
}

export function filterSelectOptions(
  options: SelectOption[],
  query: string,
): SelectOption[] {
  const trimmed = query.trim();
  if (!trimmed) return options;
  const tokens = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  return options.filter((opt) => {
    const haystack = [
      opt.label,
      opt.description ?? "",
      opt.keywords ?? "",
      opt.value,
    ]
      .join(" ")
      .toLowerCase();
    return tokens.every((tok) => haystack.includes(tok));
  });
}
