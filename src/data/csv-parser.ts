const delimiters = [",", ";", "\t"] as const;

export type CsvDelimiter = (typeof delimiters)[number];
export type CsvRow = Record<string, string>;

export interface CsvOptions {
  /** Override detection for ambiguous input. */
  delimiter?: CsvDelimiter;
  /** Use the first record as keys (default), or generate column_1, column_2, … */
  header?: boolean;
}

/** Count unquoted separators in the first logical record. Ties prefer comma, then semicolon. */
export function detectCsvDelimiter(text: string): CsvDelimiter {
  const counts = { ",": 0, ";": 0, "\t": 0 };
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (quoted) continue;
    if (char === "\r" || char === "\n") break;
    if (char === "," || char === ";" || char === "\t") counts[char]++;
  }
  return delimiters.reduce((best, d) => counts[d] > counts[best] ? d : best);
}

function columnKeys(fields: string[]): string[] {
  // Reserve literal names first so a repeated "id" cannot take a later "id_2".
  const reserved = new Set(fields);
  const used = new Set<string>();
  const next = new Map<string, number>();
  return fields.map((name, i) => {
    const base = name || `column_${i + 1}`;
    let key = base;
    let suffix = next.get(base) ?? 2;
    while (used.has(key) || (key !== name && reserved.has(key))) {
      key = `${base}_${suffix++}`;
    }
    next.set(base, suffix);
    used.add(key);
    return key;
  });
}

function splitRecord(record: string, delimiter: CsvDelimiter, recordNumber: number): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i < record.length; i++) {
    const char = record[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (record[i + 1] === '"') {
        field += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === delimiter) {
      fields.push(field);
      field = "";
      closed = false;
    } else if (closed || (char === '"' && field !== "")) {
      throw new Error(`CSV record ${recordNumber}: unexpected quote or text after closing quote.`);
    } else if (char === '"') {
      quoted = true;
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error(`CSV record ${recordNumber}: unclosed quote.`);
  fields.push(field);
  return fields;
}

class CsvReader {
  private delimiter?: CsvDelimiter;
  private keys?: string[];
  private recordNumber = 0;
  private pending = "";
  private first = true;
  private readonly header: boolean;
  private quoted = false;
  private skipLF = false;

  constructor(options: CsvOptions) {
    this.header = options.header ?? true;
    this.delimiter = options.delimiter;
    if (this.delimiter !== undefined && !delimiters.includes(this.delimiter)) {
      throw new Error("CSV delimiter must be a comma, semicolon or tab.");
    }
  }

  private *record(): Generator<CsvRow> {
    this.delimiter ??= detectCsvDelimiter(this.pending);
    const fields = splitRecord(this.pending, this.delimiter, ++this.recordNumber);
    this.pending = "";
    if (!this.keys) {
      if (this.header) {
        this.keys = columnKeys(fields);
        return;
      }
      this.keys = fields.map((_, i) => `column_${i + 1}`);
    }
    if (fields.length !== this.keys.length) {
      throw new Error(`CSV record ${this.recordNumber}: expected ${this.keys.length} fields, got ${fields.length}.`);
    }
    yield Object.fromEntries(this.keys.map((key, i) => [key, fields[i]]));
  }

  *read(chunk: string): Generator<CsvRow> {
    if (typeof chunk !== "string") throw new Error("Expected decoded CSV text chunks.");
    if (!chunk) return;
    let start = this.first && chunk[0] === "\uFEFF" ? 1 : 0;
    this.first = false;
    for (let i = start; i < chunk.length; i++) {
      const char = chunk[i];
      if (this.skipLF) {
        this.skipLF = false;
        if (char === "\n") {
          start = i + 1;
          continue;
        }
      }
      // A doubled quote toggles twice, even when the pair straddles chunks.
      if (char === '"') this.quoted = !this.quoted;
      if (!this.quoted && (char === "\r" || char === "\n")) {
        this.pending += chunk.slice(start, i);
        start = i + 1;
        this.skipLF = char === "\r";
        yield* this.record();
      }
    }
    this.pending += chunk.slice(start);
  }

  *finish(): Generator<CsvRow> {
    if (this.pending !== "") yield* this.record();
  }
}

/**
 * Yield rows from text or decoded chunks, buffering only the current record and keys.
 * A leading BOM is ignored. Blank and repeated headers get unique keys.
 * Throws on invalid quoting or a record with an unexpected number of fields.
 */
export function* parseCsv(input: string | Iterable<string>, options: CsvOptions = {}): Generator<CsvRow> {
  const reader = new CsvReader(options);
  for (const chunk of typeof input === "string" ? [input] : input) yield* reader.read(chunk);
  yield* reader.finish();
}

/** Parse decoded text chunks from an async source, such as a file stream with UTF-8 encoding. */
export async function* parseCsvStream(input: AsyncIterable<string>, options: CsvOptions = {}): AsyncGenerator<CsvRow> {
  const reader = new CsvReader(options);
  for await (const chunk of input) yield* reader.read(chunk);
  yield* reader.finish();
}
