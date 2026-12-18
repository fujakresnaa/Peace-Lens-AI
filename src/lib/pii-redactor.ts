export interface PiiRedactionResult {
  redactedText: string;
  removedCount: number;
  categories: string[];
}

const REDACTION_PATTERNS: Array<{
  category: string;
  regex: RegExp;
  replacement: string;
}> = [
  {
    category: "tautan_profil",
    regex:
      /(?:https?:\/\/|www\.)[^\s<>"')]+|(?:instagram\.com|tiktok\.com|facebook\.com|fb\.com|x\.com|twitter\.com|threads\.net|youtube\.com|youtu\.be|wa\.me|t\.me|linktr\.ee|bit\.ly|s\.id)\/[^\s<>"')]+/gi,
    replacement: "[TAUTAN_DIHAPUS]",
  },
  {
    category: "email",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: "[EMAIL_DIHAPUS]",
  },
  {
    category: "nama_akun",
    regex: /(?:^|(?<=[\s(\[:,]))@[A-Za-z0-9_.]{2,30}\b/g,
    replacement: "[AKUN_DIHAPUS]",
  },
  {
    category: "nik",
    regex: /\b\d{4}[\s.-]?\d{4}[\s.-]?\d{4}[\s.-]?\d{4}\b/g,
    replacement: "[NIK_DIHAPUS]",
  },
  {
    category: "nomor_telepon",
    regex:
      /(?:\+62|62|0)[\s.-]?(?:8[1-9]|231|21|22|24|31)(?:[\s.-]?\d){6,11}\b|\(\s*0\d{2,3}\s*\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b|\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    replacement: "[TELEPON_DIHAPUS]",
  },
];

const PROMPT_INJECTION_TAG_RE =
  /<\/?\s*(?:untrusted_post|system|assistant|developer|user|instructions?|prompt)\s*>|<\|[^|>]{1,40}\|>/gi;

/**
 * Menghapus informasi identitas pribadi (PII) sebelum teks dikirim ke model LLM
 * atau disimpan ke database, sesuai kebijakan privasi Peace Lens AI.
 */
export function redactPii(input: string): PiiRedactionResult {
  let current = input.trim();
  let removedCount = 0;
  const foundCategories = new Set<string>();

  for (const rule of REDACTION_PATTERNS) {
    current = current.replace(rule.regex, () => {
      removedCount += 1;
      foundCategories.add(rule.category);
      return rule.replacement;
    });
  }

  return {
    redactedText: current,
    removedCount,
    categories: [...foundCategories],
  };
}

/**
 * Menetralkan tag delimiter (mis. </UNTRUSTED_POST>, <system>, <|im_start|>)
 * di dalam teks unggahan tidak tepercaya sebelum masuk ke prompt LLM.
 */
export function sanitizeUntrustedPostForPrompt(input: string): string {
  return input.replace(PROMPT_INJECTION_TAG_RE, (matched) =>
    matched.replace(/</g, "[").replace(/>/g, "]"),
  );
}
