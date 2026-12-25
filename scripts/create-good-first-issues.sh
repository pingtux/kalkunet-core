#!/usr/bin/env bash
set -euo pipefail

# Creates 25 substantive, technically rigorous engineering issues on pingtux/kalkunet-core.
# Prerequisite: run `gh auth login` once first.

REPO="${1:-pingtux/kalkunet-core}"

gh label create "help wanted" --repo "$REPO" --color "008672" --description "Substantive engineering contribution welcome" --force || true
gh label create "good first issue" --repo "$REPO" --color "7057ff" --description "Well-scoped standalone module" --force || true
gh label create "networking" --repo "$REPO" --color "1d76db" --description "IPv4/IPv6, DNS, routing & protocols" --force || true
gh label create "security" --repo "$REPO" --color "d93f0b" --description "Forensics, parsers & sanitization" --force || true
gh label create "algorithms" --repo "$REPO" --color "5319e7" --description "Numerical, packing & diff algorithms" --force || true

issues=(
  "networking|Implement RFC 5952 IPv6 canonical compression and full expansion|Create \`src/network/ipv6-cidr.ts\` implementing strict RFC 5952 IPv6 address compression (longest run of zero hextets, tie-breaking leftmost, never compressing a single \`0\`) and full 128-bit \`BigInt\` subnet calculation (network, last address, host count) with RFC 5952 test vectors."
  "networking|Add IPv4 CIDR exclusion / allowlist subtraction (WireGuard AllowedIPs)|Implement \`subtractCidrs(base: string[], exclude: string[]): string[]\` in \`src/network/vlsm-allocator.ts\` that removes excluded CIDRs from base ranges and returns the minimal aggregated CIDR list (used for WireGuard split-tunneling \`AllowedIPs\`)."
  "networking|Implement RFC 1035 DNS wire-format query & response packet decoder|Create \`src/network/dns-wire-parser.ts\` decoding raw \`Uint8Array\` DNS messages (header flags, QNAME label decompression with pointer loop protection, and A/AAAA/CNAME/MX/TXT RDATA records)."
  "networking|Implement SPF (RFC 7208) policy parser with 10-DNS-lookup budget auditor|Create \`src/network/spf-parser.ts\` parsing \`v=spf1\` records, extracting \`include\`, \`a\`, \`mx\`, \`ip4\`, \`ip6\`, \`redirect\`, and \`all\` mechanisms while flagging syntax errors and RFC 7208 lookup-limit violations."
  "networking|Implement TCP/IPv4/WireGuard MTU & MSS overhead calculator|Create \`src/network/mtu-mss.ts\` computing optimal MTU and TCP MSS across Ethernet, PPPoE (8B), VLAN 802.1Q (4B), IPv4/IPv6, WireGuard (60B/80B), and IPSec ESP encapsulation stacks."
  "security|Implement RFC 5322 email header parser & Authentication-Results analyzer|Create \`src/forensics/email-headers.ts\` parsing folded multi-line headers, extracting \`Received\` hop chain with timestamps/IPs, and evaluating SPF/DKIM/DMARC alignment plus \`From\` vs \`Return-Path\` spoofing."
  "security|Implement ASN.1 DER binary parser for X.509 certificate metadata|Create \`src/forensics/asn1-der.ts\` decoding DER TLV (Tag-Length-Value) structures from \`Uint8Array\` to extract X.509 subject/issuer DN, validity dates, and Subject Alternative Names (SAN) without external crypto libraries."
  "security|Add polyglot & trailing-payload detector to file-signature forensics|Extend \`src/forensics/file-signature.ts\` to inspect EOF markers (\`IEND\` for PNG, \`%%EOF\` for PDF, \`FFD9\` for JPEG) and detect appended ZIP/executable polyglot payloads hidden after image/PDF footers."
  "security|Implement Shannon entropy & high-entropy secret scanner in secret-sanitizer|Extend \`src/security/secret-sanitizer.ts\` with Shannon entropy calculation per token to catch unknown high-entropy API keys/secrets (e.g., \`TOKEN=...\`, \`SECRET=...\`) while avoiding false positives on UUIDs and base64 paths."
  "security|Add IPv6 & CIDR-preserving redaction to secret-sanitizer|Extend \`src/security/secret-sanitizer.ts\` to detect compressed and full IPv6 addresses (RFC 4291) and mask them deterministically as \`[IPV6_1]\` with lossless \`restoreSecrets\` support."
  "security|Implement pure-TypeScript PDF trailer & incremental-update inspector|Create \`src/forensics/pdf-revision-audit.ts\` scanning raw PDF bytes for multiple \`%%EOF\` / \`startxref\` markers, \`/Producer\` / \`/Creator\` metadata mismatches, and incremental edit counts to flag tampered receipts."
  "security|Implement ZIP central directory & EOCD binary parser (zero-dependency)|Create \`src/forensics/zip-inspector.ts\` parsing ZIP End-of-Central-Directory and Central Directory headers from \`Uint8Array\` to list entries, compression methods, CRC32 checksums, and detect zip-slip path traversal (\`../\`)."
  "algorithms|Implement Myers O(ND) shortest-edit-script line & word diff engine|Create \`src/algorithms/myers-diff.ts\` implementing Eugene Myers' O(ND) diff algorithm returning minimal \`same | add | del\` hunks with unified diff formatting and performance tests on 2,000-line inputs."
  "algorithms|Implement 2D Guillotine bin-packing optimizer with kerf & rotation|Create \`src/algorithms/guillotine-2d.ts\` implementing Best-Short-Side-Fit (BSSF) 2D guillotine sheet packing with saw blade kerf allowance, optional 90-degree rotation, and multi-sheet waste metrics."
  "algorithms|Implement ITU-R BS.1770-4 K-weighting biquad filter & gated LUFS meter|Create \`src/audio/lufs-bs1770.ts\` implementing exact BS.1770-4 stage-1 pre-filter and stage-2 RLB biquad coefficients for 48 kHz PCM buffers plus -70 LUFS absolute and -10 LU relative gating."
  "algorithms|Implement RFC 4180 streaming CSV/TSV parser & dialect auto-detector|Create \`src/data/csv-parser.ts\` handling quoted multiline fields, escaped quotes, UTF-8 BOM, automatic delimiter detection (\`,\`, \`;\`, \`\\t\`), and column-key deduplication."
  "algorithms|Implement 5-field Cron expression parser & next-N-runs scheduler|Create \`src/datetime/cron-scheduler.ts\` parsing standard 5-field cron expressions (ranges, steps, lists, named months/weekdays) and computing the next N execution UTC timestamps accurately across leap years."
  "algorithms|Implement two-proportion Z-test, Wilson score CI & statistical power engine|Create \`src/stats/ab-testing.ts\` computing two-tailed p-values via high-precision \`erfc\`, Wilson score confidence intervals for conversion rates, and minimum sample size per arm at configurable power."
  "algorithms|Implement IEEE-754 single & double precision bit-level inspector|Create \`src/binary/ieee754.ts\` decomposing JS numbers into sign, exponent, mantissa bits, subnormal/NaN/Infinity classification, and ULP (unit in the last place) step size."
  "algorithms|Implement IBAN (ISO 13616) mod-97 validator & country length registry|Create \`src/finance/iban-validator.ts\` performing BigInt ISO 7064 mod-97-10 checksum verification and country-specific IBAN length validation for 50+ countries."
  "algorithms|Implement XIRR (Newton-Raphson) & XNPV irregular-date cashflow solver|Create \`src/finance/xirr.ts\` solving internal rate of return for irregular calendar cashflow dates using safeguarded Newton-Raphson / Brent bracketing with convergence tests."
  "algorithms|Implement high-precision Jean Meeus lunar phase & next syzygy solver|Upgrade \`src/astronomy/moon-phase.ts\` with Meeus Chapter 49 periodic perturbation terms for New Moon / Full Moon JDE calculation accurate to within 2 minutes across 1900–2100."
  "algorithms|Implement WebVTT / SubRip (.srt) parser, ms time-shifter & CPS auditor|Create \`src/media/subtitle-parser.ts\` parsing SRT and WebVTT cue blocks, shifting timestamps safely without negative underflow, stripping HTML tags, and auditing Characters Per Second (CPS)."
  "networking|Implement BGP AS-path & bogon/martian IPv4 prefix filter|Create \`src/network/bogon-filter.ts\` classifying IPv4 prefixes against IANA special-purpose registries (RFC 6890: CGNAT \`100.64.0.0/10\`, TEST-NETs, multicast, link-local, documentation blocks)."
  "algorithms|Add property-based fuzz & round-trip test suite for VLSM & CIDR aggregation|Expand \`tests/\` with randomized invariant tests proving \`aggregateCidrs\` preserves exact IP coverage (zero added/lost addresses) and \`allocateVlsm\` never produces overlapping ranges."
)

for entry in "${issues[@]}"; do
  label="${entry%%|*}"
  rest="${entry#*|}"
  title="${rest%%|*}"
  body="${rest#*|}"
  echo "Creating issue: [$label] $title"
  gh issue create \
    --repo "$REPO" \
    --title "$title" \
    --body "$body

### Technical Requirements
- Pure TypeScript with strict typing (\`strict: true\`), zero runtime dependencies
- Export public API and types from \`src/index.ts\`
- Include comprehensive Vitest unit tests covering RFC/standard test vectors and edge cases
- \`npm run typecheck && npm test && npm run build\` must pass cleanly" \
    --label "$label" \
    --label "help wanted"
done

echo "Done! All 25 engineering issues created on $REPO."
