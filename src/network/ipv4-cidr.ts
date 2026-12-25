export interface Ipv4SubnetInfo {
  cidr: string;
  ip: string;
  prefix: number;
  netmask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
}

export function ipv4ToInt(ip: string): number {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) throw new Error(`Invalid IPv4 address: "${ip}"`);
  let out = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) throw new Error(`Invalid IPv4 octet: "${part}"`);
    const n = Number(part);
    if (n < 0 || n > 255) throw new Error(`IPv4 octet out of range (0-255): ${n}`);
    out = (out * 256) + n;
  }
  return out >>> 0;
}

export function intToIpv4(num: number): string {
  const u = num >>> 0;
  return [(u >>> 24) & 255, (u >>> 16) & 255, (u >>> 8) & 255, u & 255].join(".");
}

/**
 * Calculate complete IPv4 subnet parameters from CIDR notation (e.g. "192.168.1.42/24").
 */
export function calculateIpv4Subnet(cidrInput: string): Ipv4SubnetInfo {
  const [ipPart, prefixPart] = cidrInput.trim().split("/");
  if (!ipPart || prefixPart === undefined || !/^\d+$/.test(prefixPart)) {
    throw new Error(`Invalid CIDR notation: "${cidrInput}". Expected format like "192.168.1.0/24".`);
  }
  const prefix = Number(prefixPart);
  if (prefix < 0 || prefix > 32) {
    throw new Error(`CIDR prefix must be between 0 and 32, got /${prefix}.`);
  }

  const ipInt = ipv4ToInt(ipPart);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts: number;
  let firstHostInt: number;
  let lastHostInt: number;

  if (prefix === 32) {
    usableHosts = 1;
    firstHostInt = networkInt;
    lastHostInt = networkInt;
  } else if (prefix === 31) {
    // RFC 3021 point-to-point link
    usableHosts = 2;
    firstHostInt = networkInt;
    lastHostInt = broadcastInt;
  } else {
    usableHosts = Math.max(0, totalAddresses - 2);
    firstHostInt = (networkInt + 1) >>> 0;
    lastHostInt = (broadcastInt - 1) >>> 0;
  }

  return {
    cidr: `${intToIpv4(networkInt)}/${prefix}`,
    ip: intToIpv4(ipInt),
    prefix,
    netmask: intToIpv4(maskInt),
    wildcard: intToIpv4(wildcardInt),
    network: intToIpv4(networkInt),
    broadcast: intToIpv4(broadcastInt),
    firstHost: intToIpv4(firstHostInt),
    lastHost: intToIpv4(lastHostInt),
    totalAddresses,
    usableHosts,
  };
}
