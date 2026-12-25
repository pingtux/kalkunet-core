import { calculateIpv4Subnet, intToIpv4, ipv4ToInt, type Ipv4SubnetInfo } from "./ipv4-cidr.js";

export interface VlsmRequest {
  name: string;
  requiredHosts: number;
}

export interface VlsmAllocation {
  name: string;
  requiredHosts: number;
  subnet: Ipv4SubnetInfo;
  utilizationPercent: number;
}

export interface VlsmPlan {
  parentCidr: string;
  allocations: VlsmAllocation[];
  totalAllocatedAddresses: number;
  remainingAddresses: number;
  overallUtilizationPercent: number;
}

/**
 * Allocate non-overlapping Variable-Length Subnet Masks (VLSM) from a parent CIDR block.
 * Sorts requests largest-first for optimal alignment and zero fragmentation waste.
 */
export function allocateVlsm(parentCidr: string, requests: VlsmRequest[]): VlsmPlan {
  const parent = calculateIpv4Subnet(parentCidr);
  if (!requests.length) {
    return {
      parentCidr: parent.cidr,
      allocations: [],
      totalAllocatedAddresses: 0,
      remainingAddresses: parent.totalAddresses,
      overallUtilizationPercent: 0,
    };
  }

  const sorted = [...requests].sort((a, b) => b.requiredHosts - a.requiredHosts);
  const parentEnd = ipv4ToInt(parent.broadcast);
  let cursor = ipv4ToInt(parent.network);
  let totalAllocated = 0;
  let totalRequested = 0;
  const allocations: VlsmAllocation[] = [];

  for (const req of sorted) {
    if (!Number.isInteger(req.requiredHosts) || req.requiredHosts < 1) {
      throw new Error(`Invalid requiredHosts for "${req.name}": must be a positive integer.`);
    }
    // Determine smallest prefix supporting requiredHosts (RFC 3021 /31 for 2 hosts, /32 for 1)
    let prefix: number;
    if (req.requiredHosts === 1) prefix = 32;
    else if (req.requiredHosts === 2) prefix = 31;
    else {
      const hostBits = Math.ceil(Math.log2(req.requiredHosts + 2));
      prefix = Math.max(0, 32 - hostBits);
    }

    const blockSize = Math.pow(2, 32 - prefix);
    // Align cursor to blockSize boundary
    const rem = cursor % blockSize;
    if (rem !== 0) cursor = (cursor + (blockSize - rem)) >>> 0;

    if (cursor + blockSize - 1 > parentEnd) {
      throw new Error(
        `Address space exhausted in ${parent.cidr}: cannot allocate "${req.name}" (${req.requiredHosts} hosts, /${prefix}).`,
      );
    }

    const subnet = calculateIpv4Subnet(`${intToIpv4(cursor)}/${prefix}`);
    const util = Math.round((req.requiredHosts / subnet.usableHosts) * 1000) / 10;
    allocations.push({
      name: req.name,
      requiredHosts: req.requiredHosts,
      subnet,
      utilizationPercent: Math.min(100, util),
    });

    cursor = (cursor + blockSize) >>> 0;
    totalAllocated += blockSize;
    totalRequested += req.requiredHosts;
  }

  return {
    parentCidr: parent.cidr,
    allocations,
    totalAllocatedAddresses: totalAllocated,
    remainingAddresses: Math.max(0, parent.totalAddresses - totalAllocated),
    overallUtilizationPercent: Math.round((totalRequested / parent.totalAddresses) * 1000) / 10,
  };
}

/**
 * Aggregate adjacent or overlapping IPv4 CIDR blocks into minimal supernets (route summarization).
 */
export function aggregateCidrs(cidrs: string[]): string[] {
  if (!cidrs.length) return [];
  const ranges = cidrs.map((c) => {
    const info = calculateIpv4Subnet(c);
    return { start: ipv4ToInt(info.network), end: ipv4ToInt(info.broadcast) };
  });
  ranges.sort((a, b) => a.start - b.start || a.end - b.end);

  // Merge overlapping or contiguous integer intervals
  const merged: Array<{ start: number; end: number }> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 1) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }

  // Decompose each merged interval into maximal aligned CIDR blocks
  const result: string[] = [];
  for (const m of merged) {
    let cur = m.start;
    while (cur <= m.end) {
      let maxBits = 0;
      while (maxBits < 32) {
        const nextSize = Math.pow(2, maxBits + 1);
        if (cur % nextSize !== 0 || cur + nextSize - 1 > m.end) break;
        maxBits++;
      }
      const prefix = 32 - maxBits;
      result.push(`${intToIpv4(cur)}/${prefix}`);
      cur += Math.pow(2, maxBits);
    }
  }
  return result;
}
