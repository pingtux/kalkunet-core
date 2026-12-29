# kalkunet-core

Zero-dependency TypeScript engineering, networking, binary forensics, and security sanitization library — extracted from and powering [kalkunet.com](https://kalkunet.com) (580+ client-side technical tools & calculators).

- **Zero runtime dependencies** — pure TypeScript (`dist/*.d.ts`) running in Node.js, Bun, Deno, and browsers
- **Network Engineering:** IPv4 CIDR/Subnet math (RFC 3021 `/31` & `/32`), VLSM bin-packing allocator, and minimal CIDR route aggregation / supernetting
- **Binary Forensics:** Magic-byte file signature verification & extension-spoof detection (`Uint8Array`)
- **AI Privacy & Security:** Deterministic secret/PII redaction with Luhn credit-card validation and lossless local vault restoration
- **Finance & Astronomy:** Payment gateway reverse-billing engine & J2000 synodic lunar phase model

## Installation

```bash
npm install kalkunet-core
```

## Quick Start

```ts
import {
  allocateVlsm,
  aggregateCidrs,
  inspectFileSignature,
  sanitizeSecrets,
  restoreSecrets,
} from "kalkunet-core";

// 1. VLSM Subnet Allocation & Route Summarization
const plan = allocateVlsm("10.10.0.0/24", [
  { name: "Office-LAN", requiredHosts: 100 },
  { name: "Servers", requiredHosts: 50 },
  { name: "WAN-Link", requiredHosts: 2 },
]);
const summary = aggregateCidrs(["192.168.10.0/25", "192.168.10.128/25"]);
// => ["192.168.10.0/24"]

// 2. Binary Magic-Byte Forensics (Extension Spoof Detection)
const sig = inspectFileSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), "invoice.pdf");
// => { category: "executable", spoofedExtension: true, ... }

// 3. Deterministic AI Prompt Secret Sanitizer + Lossless Auto-Restore
const { sanitizedText, vault } = sanitizeSecrets("DB=postgres://admin:S3cr3t!@10.0.0.5:5432/app");
const restored = restoreSecrets("Check host [IPV4_1] with [DB_SECRET_1]", vault);
```

## Streaming CSV and TSV

```ts
import { parseCsv, parseCsvStream } from "kalkunet-core";

const [row] = parseCsv('city;note;note\r\nParis;"line 1\r\nline 2";ok');
// { city: "Paris", note: "line 1\r\nline 2", note_2: "ok" }

async function readRows(chunks: AsyncIterable<string>) {
  for await (const row of parseCsvStream(chunks, { delimiter: "\t", header: false })) {
    console.log(row.column_1, row.column_2);
  }
}
```

Pass decoded text or an iterable of text chunks to `parseCsv`. For async sources, use
`parseCsvStream` with a streaming decoder such as a Node file stream set to UTF-8.
Both ignore a leading BOM and preserve spaces and quoted line breaks.
`detectCsvDelimiter` counts commas, semicolons and tabs outside quotes in the first
record. Set `delimiter` explicitly for ambiguous or single-column files.

The first row supplies column names by default. Blank names use `column_1`,
`column_2`, etc. Repeated names get a unique numeric suffix. Invalid quoting or a
different field count raises an error with the record number.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Contributing

We welcome technically rigorous contributions — RFC-compliant parsers, binary forensics inspectors, numerical algorithms, and edge-case test suites!

1. Browse open issues in [Issues](https://github.com/pingtux/kalkunet-core/issues).
2. Read [CONTRIBUTING.md](./CONTRIBUTING.md) for our fork, branch, test, and PR workflow.
3. Every PR is automatically verified via GitHub Actions (`tsc --noEmit`, Vitest, and `tsc` build).

## License

[MIT](./LICENSE) © 2026 [pingtux](https://github.com/pingtux)
