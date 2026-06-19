import net from 'node:net';
import { lookup } from 'node:dns/promises';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const BLOCKED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);
const PRIVATE_172_SECOND_OCTET_MIN = 16;
const PRIVATE_172_SECOND_OCTET_MAX = 31;
const PRIVATE_192_SECOND_OCTET = 168;
const PRIVATE_169_SECOND_OCTET = 254;
const CGNAT_100_SECOND_OCTET_MIN = 64;
const CGNAT_100_SECOND_OCTET_MAX = 127;
const BENCHMARK_198_SECOND_OCTET_MIN = 18;
const BENCHMARK_198_SECOND_OCTET_MAX = 19;
const MULTICAST_IPV4_FIRST_OCTET_MIN = 224;
const RESERVED_IPV4_FIRST_OCTET_MIN = 240;
const IPV6_LOOPBACK = '::1';
const IPV6_UNIQUE_LOCAL_PREFIXES = ['fc', 'fd'] as const;
const IPV6_LINK_LOCAL_PREFIX = 'fe80:';

export class SourceUrlValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'SourceUrlValidationError';
  }
}

function isPrivateIpv4(hostname: string): boolean {
  const octets = hostname.split('.').map((part) => Number(part));
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet))) {
    return false;
  }

  const [first = 0, second = 0] = octets;

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 &&
      second >= CGNAT_100_SECOND_OCTET_MIN &&
      second <= CGNAT_100_SECOND_OCTET_MAX) ||
    (first === 169 && second === PRIVATE_169_SECOND_OCTET) ||
    (first === 172 &&
      second >= PRIVATE_172_SECOND_OCTET_MIN &&
      second <= PRIVATE_172_SECOND_OCTET_MAX) ||
    (first === 192 && second === PRIVATE_192_SECOND_OCTET) ||
    (first === 198 &&
      second >= BENCHMARK_198_SECOND_OCTET_MIN &&
      second <= BENCHMARK_198_SECOND_OCTET_MAX) ||
    first >= MULTICAST_IPV4_FIRST_OCTET_MIN ||
    first >= RESERVED_IPV4_FIRST_OCTET_MIN
  );
}

function normalizedIpAddress(address: string): string {
  return address.toLowerCase().replace(/^\[(.*)\]$/, '$1');
}

export function isBlockedResolvedAddress(address: string): boolean {
  const normalized = normalizedIpAddress(address);
  const ipVersion = net.isIP(normalized);
  if (ipVersion === 0) {
    return false;
  }

  if (ipVersion === 4) {
    return isPrivateIpv4(normalized);
  }

  return (
    normalized === IPV6_LOOPBACK ||
    normalized.startsWith(IPV6_LINK_LOCAL_PREFIX) ||
    IPV6_UNIQUE_LOCAL_PREFIXES.some((prefix) => normalized.startsWith(prefix))
  );
}

export function validateOfficialSourceUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  const hostname = url.hostname.toLowerCase();

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new SourceUrlValidationError(`Unsupported source URL protocol: ${url.protocol}`);
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new SourceUrlValidationError(`Blocked local source hostname: ${hostname}`);
  }

  if (isBlockedResolvedAddress(hostname)) {
    throw new SourceUrlValidationError(`Blocked private source address: ${hostname}`);
  }

  return url;
}

export async function assertOfficialSourceUrlResolvesPublicly(url: URL): Promise<void> {
  const records = await lookup(url.hostname, { all: true, verbatim: true });
  const blockedRecord = records.find((record) => isBlockedResolvedAddress(record.address));
  if (blockedRecord !== undefined) {
    throw new SourceUrlValidationError(`Blocked private source address: ${blockedRecord.address}`);
  }
}
