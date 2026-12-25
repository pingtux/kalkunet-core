import { describe, expect, it } from "vitest";
import {
  aggregateCidrs,
  allocateVlsm,
  calculateIpv4Subnet,
  calculateMoonPhase,
  calculateNetPayout,
  calculateReverseInvoice,
  GATEWAY_PRESETS,
  inspectFileSignature,
  isValidLuhn,
  restoreSecrets,
  sanitizeSecrets,
} from "../src/index.js";

describe("calculateIpv4Subnet", () => {
  it("computes standard /24 subnet accurately", () => {
    const res = calculateIpv4Subnet("192.168.1.42/24");
    expect(res.network).toBe("192.168.1.0");
    expect(res.broadcast).toBe("192.168.1.255");
    expect(res.netmask).toBe("255.255.255.0");
    expect(res.wildcard).toBe("0.0.0.255");
    expect(res.firstHost).toBe("192.168.1.1");
    expect(res.lastHost).toBe("192.168.1.254");
    expect(res.usableHosts).toBe(254);
  });

  it("handles RFC 3021 /31 point-to-point links & /32 host routes", () => {
    const p2p = calculateIpv4Subnet("10.0.0.1/31");
    expect(p2p.usableHosts).toBe(2);
    expect(p2p.firstHost).toBe("10.0.0.0");
    expect(p2p.lastHost).toBe("10.0.0.1");

    const host = calculateIpv4Subnet("203.0.113.7/32");
    expect(host.usableHosts).toBe(1);
    expect(host.network).toBe("203.0.113.7");
  });

  it("rejects invalid octets and prefix lengths", () => {
    expect(() => calculateIpv4Subnet("999.1.1.1/24")).toThrow();
    expect(() => calculateIpv4Subnet("10.0.0.1/33")).toThrow();
  });
});

describe("VLSM allocation & CIDR route aggregation", () => {
  it("packs non-overlapping VLSM subnets largest-first", () => {
    const plan = allocateVlsm("10.10.0.0/24", [
      { name: "WAN-Link", requiredHosts: 2 },
      { name: "Office-LAN", requiredHosts: 100 },
      { name: "Servers", requiredHosts: 50 },
    ]);
    expect(plan.allocations[0].name).toBe("Office-LAN");
    expect(plan.allocations[0].subnet.cidr).toBe("10.10.0.0/25");
    expect(plan.allocations[1].name).toBe("Servers");
    expect(plan.allocations[1].subnet.cidr).toBe("10.10.0.128/26");
    expect(plan.allocations[2].name).toBe("WAN-Link");
    expect(plan.allocations[2].subnet.cidr).toBe("10.10.0.192/31");
  });

  it("throws when parent CIDR space is exhausted", () => {
    expect(() =>
      allocateVlsm("192.168.1.0/26", [
        { name: "Dept-A", requiredHosts: 50 },
        { name: "Dept-B", requiredHosts: 50 },
      ]),
    ).toThrow(/exhausted/i);
  });

  it("aggregates contiguous /25 blocks into a single /24 supernet", () => {
    expect(aggregateCidrs(["192.168.10.0/25", "192.168.10.128/25"])).toEqual(["192.168.10.0/24"]);
  });
});

describe("binary file signature & extension spoof forensics", () => {
  it("identifies a Windows PE executable disguised as a PDF", () => {
    const peBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const match = inspectFileSignature(peBytes, "invoice_2026.pdf");
    expect(match.category).toBe("executable");
    expect(match.spoofedExtension).toBe(true);
  });

  it("validates genuine PDF header without spoof flag", () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const match = inspectFileSignature(pdfBytes, "contract.pdf");
    expect(match.mime).toBe("application/pdf");
    expect(match.spoofedExtension).toBe(false);
  });
});

describe("deterministic secret sanitizer & reversible vault", () => {
  it("validates Luhn checksums accurately", () => {
    expect(isValidLuhn("4532-0151-1283-0366")).toBe(true);
    expect(isValidLuhn("4532-0151-1283-0367")).toBe(false);
  });

  it("sanitizes secrets deterministically and restores AI replies losslessly", () => {
    const raw = "DB=postgres://admin:S3cr3t!@10.0.0.5:5432/app email=ops@acme.io card=4532015112830366";
    const { sanitizedText, vault, redactedCount } = sanitizeSecrets(raw);
    expect(redactedCount).toBe(4);
    expect(sanitizedText).not.toContain("S3cr3t!");
    expect(sanitizedText).not.toContain("10.0.0.5");
    expect(sanitizedText).not.toContain("ops@acme.io");
    expect(sanitizedText).not.toContain("4532015112830366");

    const aiReply = `Check host [IPV4_1] with password [DB_SECRET_1] and alert [EMAIL_1].`;
    const restored = restoreSecrets(aiReply, vault);
    expect(restored).toBe("Check host 10.0.0.5 with password S3cr3t! and alert ops@acme.io.");
  });
});

describe("payment fee & reverse invoice", () => {
  it("calculates Stripe US net payout & exact reverse invoice", () => {
    const net = calculateNetPayout(1000, GATEWAY_PRESETS["stripe-us"]);
    expect(net.netAmount).toBe(970.7);

    const rev = calculateReverseInvoice(1000, GATEWAY_PRESETS["stripe-us"]);
    expect(rev.grossAmount).toBe(1030.18);
    expect(rev.netAmount).toBe(1000);
  });
});

describe("calculateMoonPhase", () => {
  it("computes New Moon at J2000 epoch and Full Moon half-cycle later", () => {
    const nm = calculateMoonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14, 0)));
    expect(nm.phaseName).toBe("New Moon");
    expect(nm.illuminationPercent).toBe(0);

    const fm = calculateMoonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14, 0) + 14.765 * 86_400_000));
    expect(fm.phaseName).toBe("Full Moon");
    expect(fm.illuminationPercent).toBeGreaterThan(99);
  });
});
