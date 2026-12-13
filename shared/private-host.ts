const bareHost = (host: unknown): string => String(host ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");

function ipv4(host: string): number[] | null {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!parts) return null;
  const octets = parts.slice(1).map(Number);
  return octets.some((octet) => octet > 255) ? null : octets;
}

export function isLoopbackHost(host: unknown): boolean {
  const name = bareHost(host);
  const v4 = ipv4(name);
  return name === "localhost" || name.endsWith(".localhost") || name === "::1" || (v4 !== null && v4[0] === 127);
}

/** A host reachable only from this machine or a private network the person controls. */
export function isPrivateHost(host: unknown): boolean {
  const name = bareHost(host);
  if (!name) return false;
  const v4 = ipv4(name);
  if (v4) {
    const [a, b] = v4;
    return a === 127 || a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b! >= 64 && b! <= 127);
  }
  if (/^\d+(\.\d+){0,3}$/.test(name)) return false;
  if (name.includes(":")) return name === "::1" || /^f[cd][0-9a-f]{0,2}:/.test(name) || /^fe[89ab][0-9a-f]?:/.test(name);
  if (isLoopbackHost(name) || [".ts.net", ".local", ".home.arpa"].some((suffix) => name.endsWith(suffix))) return true;
  return !name.includes(".") && /^[a-z0-9-]+$/.test(name);
}
