/** Plain-text SubRip or WebVTT cue with integer, elapsed millisecond offsets. */
export interface SubtitleCue {
  id?: string;
  startMs: number;
  endMs: number;
  text: string;
}

/** Reading load for one cue. The limit is exclusive and CPS is not rounded. */
export interface SubtitleReadingSpeed {
  index: number;
  characters: number;
  cps: number;
  exceedsLimit: boolean;
}

function timestamp(value: string): number {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value);
  if (!match) throw new Error("Invalid subtitle timestamp");
  const ms = Number(match[1] ?? 0) * 3600000 + Number(match[2]) * 60000 +
    Number(match[3]) * 1000 + Number(match[4]);
  if (!Number.isSafeInteger(ms)) throw new Error("Subtitle timestamp is too large");
  return ms;
}

function validate(cue: SubtitleCue): void {
  const { startMs, endMs, text } = cue;
  if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) ||
      startMs < 0 || endMs <= startMs) {
    throw new Error("Cue times must be nonnegative safe integers with endMs > startMs");
  }
  if (typeof text !== "string" || !text.trim()) throw new Error("Empty subtitle text");
}

const entities: Record<string, string> = {
  amp: "&", gt: ">", lt: "<", nbsp: "\u00a0", quot: '"', apos: "'",
  lrm: "\u200e", rlm: "\u200f",
};

/**
 * Remove inline HTML and WebVTT markup while preserving line breaks.
 * Treat the result as plain text, never as trusted HTML.
 */
export function stripSubtitleTags(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[a-z][^<>\n]*>|<(?:\d{2,}:)?\d{2}:\d{2}\.\d{3}>/gi, "")
    .replace(/&(amp|gt|lt|nbsp|quot|apos|lrm|rlm);/g, (_, key: string) => entities[key]);
}

/**
 * Parse common SRT or WebVTT cue blocks. Keeps identifiers and source order.
 * VTT notes, styles, regions and positioning are omitted. Invalid cues throw.
 */
export function parseSubtitles(source: string): SubtitleCue[] {
  const lines = source.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  const cues: SubtitleCue[] = [];
  let pos = 0;
  while (pos < lines.length && !lines[pos].trim()) pos++;
  const vtt = /^WEBVTT(?:[ \t]|$)/.test(lines[pos] ?? "");
  if (vtt) {
    while (pos < lines.length && lines[pos].trim()) {
      if (lines[pos].includes("-->")) throw new Error("Expected a blank line after WEBVTT header");
      pos++;
    }
  }
  while (pos < lines.length) {
    if (!lines[pos].trim()) { pos++; continue; }
    const first = pos;
    while (pos < lines.length && lines[pos].trim()) pos++;
    if (vtt && /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[first].trim())) continue;
    const timing = first + (lines[first].includes("-->") ? 0 : 1);
    const match = lines[timing]?.trim().match(/^(\S+)[ \t]+-->[ \t]+(\S+)(?:[ \t]+.*)?$/);
    if (timing >= pos || !match) throw new Error("Missing cue timing at line " + (first + 1));
    const payload = lines.slice(timing + 1, pos);
    if (payload.some(line => /^\s*\d+:[\d:.,]+\s+-->/.test(line))) {
      throw new Error("Expected a blank line between cues");
    }
    const cue: SubtitleCue = {
      startMs: timestamp(match[1]),
      endMs: timestamp(match[2]),
      text: stripSubtitleTags(payload.join("\n")).trim(),
    };
    if (timing !== first) cue.id = lines[first].trim();
    validate(cue);
    cues.push(cue);
  }
  return cues;
}

/**
 * Shift by a signed integer number of milliseconds without modifying the input.
 * Omit fully elapsed cues and clip a partially elapsed cue at the origin.
 */
export function shiftSubtitles(cues: readonly SubtitleCue[], offsetMs: number): SubtitleCue[] {
  if (!Number.isSafeInteger(offsetMs)) throw new Error("Offset must be a safe integer in milliseconds");
  const shifted: SubtitleCue[] = [];
  for (const cue of cues) {
    validate(cue);
    const endMs = cue.endMs + offsetMs;
    if (endMs <= 0) continue;
    if (!Number.isSafeInteger(endMs)) throw new Error("Shifted timestamp is too large");
    shifted.push({ ...cue, startMs: Math.max(0, cue.startMs + offsetMs), endMs });
  }
  return shifted;
}

/**
 * Count visible graphemes, including spaces but excluding line breaks and
 * directional controls. The caller can override the default review threshold.
 */
export function auditSubtitleCps(
  cues: readonly SubtitleCue[],
  maxCps = 20,
): SubtitleReadingSpeed[] {
  if (!Number.isFinite(maxCps) || maxCps <= 0) throw new Error("CPS limit must be positive and finite");
  const segmenter = new Intl.Segmenter("und", { granularity: "grapheme" });
  return cues.map((cue, index) => {
    validate(cue);
    let characters = 0;
    for (const { segment } of segmenter.segment(cue.text)) {
      if (!/^[\r\n\u200e\u200f\u202a-\u202e\u2066-\u2069]+$/.test(segment)) characters++;
    }
    const cps = characters * 1000 / (cue.endMs - cue.startMs);
    return { index, characters, cps, exceedsLimit: cps > maxCps };
  });
}
