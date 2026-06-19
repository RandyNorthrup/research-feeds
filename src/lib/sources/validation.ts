import net from 'node:net';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const BLOCKED_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);
const PRIVATE_IPV4_RANGES: readonly [number, number][] = [
  [10, 10],
  [127, 127],
  [169, 169],
  [172, 172],
  [192, 192],
];
const PRIVATE_172_SECOND_OCTET_MIN = 16;
const PRIVATE_172_SECOND_OCTET_MAX = 31;
const PRIVATE_192_SECOND_OCTET = 168;
const PRIVATE_169_SECOND_OCTET = 254;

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
  if (PRIVATE_IPV4_RANGES.some(([min, max]) => first >= min && first <= max)) {
    if (first === 172) {
      return second >= PRIVATE_172_SECOND_OCTET_MIN && second <= PRIVATE_172_SECOND_OCTET_MAX;
    }

    if (first === 192) {
      return second === PRIVATE_192_SECOND_OCTET;
    }

    if (first === 169) {
      return second === PRIVATE_169_SECOND_OCTET;
    }

    return true;
  }

  return false;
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

  if (net.isIP(hostname) !== 0 && (isPrivateIpv4(hostname) || hostname.includes(':'))) {
    throw new SourceUrlValidationError(`Blocked private source address: ${hostname}`);
  }

  return url;
}
