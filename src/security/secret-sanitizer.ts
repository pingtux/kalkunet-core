export interface SanitizeResult {
  sanitizedText: string;
  vault: Record<string, string>;
  redactedCount: number;
}

/** Validate a digit sequence using the Luhn (mod-10) algorithm to avoid false-positive redaction of timestamps/IDs. */
export function isValidLuhn(digits: string): boolean {
  const clean = digits.replace(/\D/g, "");
  if (clean.length < 13 || clean.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = clean.length - 1; i >= 0; i--) {
    let n = clean.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

const PATTERNS: Array<{ tag: string; regex: RegExp; filter?: (m: string) => boolean }> = [
  { tag: "JWT", regex: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
  { tag: "API_KEY", regex: /\b(?:sk_live_[A-Za-z0-9]{16,}|pk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{35})\b/g },
  { tag: "EMAIL", regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { tag: "IPV4", regex: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g },
  { tag: "CARD", regex: /\b(?:\d[ -]*?){13,19}\b/g, filter: (m) => isValidLuhn(m) },
];

/**
 * Deterministically redact secrets/PII from logs or AI prompts into stable placeholders ([IPV4_1], [EMAIL_1], etc.)
 * and return a local reversible vault for lossless post-AI restoration.
 */
export function sanitizeSecrets(input: string): SanitizeResult {
  let text = input;
  const reverseMap = new Map<string, string>();
  const vault: Record<string, string> = {};
  const counters: Record<string, number> = {};

  const mask = (tag: string, raw: string): string => {
    const key = `${tag}::${raw}`;
    let token = reverseMap.get(key);
    if (!token) {
      counters[tag] = (counters[tag] || 0) + 1;
      token = `[${tag}_${counters[tag]}]`;
      reverseMap.set(key, token);
      vault[token] = raw;
    }
    return token;
  };

  // Database URI password redaction preserving protocol/host structure
  text = text.replace(
    /\b((?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^:\s/]+:)([^@\s]+)(@)/gi,
    (_m, prefix, secret, at) => `${prefix}${mask("DB_SECRET", secret)}${at}`,
  );

  for (const p of PATTERNS) {
    text = text.replace(p.regex, (m) => (p.filter && !p.filter(m) ? m : mask(p.tag, m)));
  }

  return {
    sanitizedText: text,
    vault,
    redactedCount: Object.keys(vault).length,
  };
}

/**
 * Restore placeholders inside an AI response or edited log using the local vault.
 */
export function restoreSecrets(text: string, vault: Record<string, string>): string {
  let out = text;
  for (const [token, original] of Object.entries(vault)) {
    out = out.split(token).join(original);
  }
  return out;
}
