import "server-only";
import dns from "node:dns/promises";
import net from "node:net";

const MAX_REDIRECTS = 3;
const MAX_BYTES = 800_000;
const MAX_TEXT_CHARS = 14_000;
const FETCH_TIMEOUT_MS = 9_000;

export interface FetchedWebsite {
  url: string;
  finalUrl: string;
  title: string;
  description: string;
  text: string;
}

export class WebsiteFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebsiteFetchError";
  }
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && parts[2] === 100) return true;
  if (a === 203 && b === 0 && parts[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::" || lower === "::1") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true;
  if (lower.startsWith("ff")) return true;
  if (lower.startsWith("2001:db8")) return true;
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.slice(7);
    return net.isIPv4(mapped) ? isPrivateIPv4(mapped) : true;
  }
  return false;
}

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return isPrivateIPv4(ip);
  if (net.isIPv6(ip)) return isPrivateIPv6(ip);
  return true;
}

export function normalizeWebsiteInput(website: string): URL {
  let raw = website.trim();
  if (!raw) throw new WebsiteFetchError("No website URL was provided.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new WebsiteFetchError("The website URL is not valid.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new WebsiteFetchError("Only http:// and https:// websites can be researched.");
  }
  if (url.username || url.password) {
    throw new WebsiteFetchError("Website URLs containing credentials are not allowed.");
  }
  url.hash = "";
  return url;
}

export async function assertPublicUrl(url: URL): Promise<void> {
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!hostname) throw new WebsiteFetchError("The website URL has no hostname.");
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname === "metadata.google.internal"
  ) {
    throw new WebsiteFetchError("Local and internal network addresses cannot be researched.");
  }
  if (net.isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new WebsiteFetchError("Private or reserved IP addresses cannot be researched.");
    }
    return;
  }
  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new WebsiteFetchError(`We could not resolve the website hostname (${hostname}).`);
  }
  if (!addresses.length) throw new WebsiteFetchError("The website hostname did not resolve to any address.");
  if (addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new WebsiteFetchError("The website resolves to a private or reserved network address.");
  }
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    ndash: "–",
    mdash: "—",
    rsquo: "’",
    lsquo: "‘",
    ldquo: "“",
    rdquo: "”",
    hellip: "…",
    copy: "©",
    reg: "®",
    trade: "™",
  };
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_match, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
    })
    .replace(/&([a-z]+);/gi, (match, name) => named[String(name).toLowerCase()] ?? match);
}

export function extractReadableText(html: string): { title: string; description: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const title = decodeEntities((titleMatch?.[1] || ogTitle?.[1] || "").replace(/\s+/g, " ").trim()).slice(0, 250);

  const descriptionMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const description = decodeEntities((descriptionMatch?.[1] || "").replace(/\s+/g, " ").trim()).slice(0, 600);

  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template|canvas|form)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|hr)\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|section|article|header|footer|main|aside|li|ul|ol|h[1-6]|tr|table|blockquote)>/gi, "\n")
    .replace(/<(h[1-6])[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<[^>]+>/g, " ");
  const decoded = decodeEntities(cleaned);
  const lines = decoded
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter((line) => line.length > 0 && !/^(skip to|menu|search|close)$/i.test(line));
  const dedupedLines: string[] = [];
  for (const line of lines) {
    if (dedupedLines[dedupedLines.length - 1] !== line) dedupedLines.push(line);
  }
  const body = dedupedLines.join("\n");
  const text = body.slice(0, MAX_TEXT_CHARS).trim();
  return { title, description, text };
}

async function readLimitedBody(response: Response, maxBytes: number): Promise<Uint8Array> {
  const contentLength = Number(response.headers.get("content-length") || "0");
  if (contentLength > maxBytes * 2.5) {
    throw new WebsiteFetchError("The website page is too large to research safely.");
  }
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      break;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= out.length) break;
    const slice = chunk.subarray(0, Math.min(chunk.length, out.length - offset));
    out.set(slice, offset);
    offset += slice.length;
  }
  return out;
}

/**
 * Fetches a prospect's public website with SSRF protections, redirect validation,
 * a response size limit and a timeout. Returns extracted visible text only.
 */
export async function fetchWebsite(website: string): Promise<FetchedWebsite> {
  let current = normalizeWebsiteInput(website);
  let response: Response | null = null;

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    await assertPublicUrl(current);
    try {
      response = await fetch(current.toString(), {
        method: "GET",
        redirect: "manual",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        headers: {
          "User-Agent": "PartnerPulseResearchBot/1.0 (+https://bracketzlab.com; research)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "Accept-Language": "en",
        },
        cache: "no-store",
      });
    } catch (error) {
      const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new WebsiteFetchError(isTimeout ? "The website took too long to respond." : "The website could not be reached.");
    }

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new WebsiteFetchError("The website returned an invalid redirect.");
      if (redirect === MAX_REDIRECTS) throw new WebsiteFetchError("The website redirected too many times.");
      try {
        current = new URL(location, current);
      } catch {
        throw new WebsiteFetchError("The website returned an invalid redirect URL.");
      }
      if (current.protocol !== "http:" && current.protocol !== "https:") {
        throw new WebsiteFetchError("The website redirected to an unsupported protocol.");
      }
      continue;
    }
    break;
  }

  if (!response) throw new WebsiteFetchError("The website could not be reached.");
  if (!response.ok) {
    throw new WebsiteFetchError(`The website responded with HTTP ${response.status}.`);
  }
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (
    contentType &&
    !contentType.includes("text/html") &&
    !contentType.includes("application/xhtml") &&
    !contentType.includes("text/plain") &&
    !contentType.includes("application/xml") &&
    !contentType.includes("text/xml")
  ) {
    throw new WebsiteFetchError("The website did not return an HTML or text page.");
  }

  const bytes = await readLimitedBody(response, MAX_BYTES);
  const html = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const { title, description, text } = extractReadableText(html);
  if (!text && !description) {
    throw new WebsiteFetchError("The website page had little or no readable content.");
  }
  return {
    url: website,
    finalUrl: current.toString(),
    title: title || current.hostname,
    description,
    text: [description, text].filter(Boolean).join("\n").slice(0, MAX_TEXT_CHARS),
  };
}
