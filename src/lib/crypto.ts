import crypto from "node:crypto";
import { ConfigurationError } from "@/lib/env";
import { getEncryptionKeyInput } from "@/lib/env";

function loadEncryptionKey(): Buffer {
  const input = getEncryptionKeyInput().trim();
  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(input)) {
    key = Buffer.from(input, "hex");
  } else {
    key = Buffer.from(input, "base64");
  }
  if (key.length !== 32) {
    throw new ConfigurationError(
      "CREDENTIALS_ENCRYPTION_KEY must decode to exactly 32 bytes (base64 or 64-character hex).",
    );
  }
  return key;
}

/**
 * AES-256-GCM authenticated encryption for provider credentials and OAuth tokens.
 * Output format: v1.<iv>.<authTag>.<ciphertext> (base64url).
 */
export function encryptSecret(plaintext: string): string {
  const key = loadEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptSecret(payload: string): string {
  const key = loadEncryptionKey();
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted credential format.");
  }
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const encrypted = Buffer.from(parts[3], "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function hmacSha256(value: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  return `${local.slice(0, 2)}${"*".repeat(Math.max(2, Math.min(local.length - 2, 5)))}@${domain}`;
}
