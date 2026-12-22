import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  hmacSha256,
  maskEmail,
  randomToken,
  safeEqual,
  sha256Hex,
} from "@/lib/crypto";

const KEY_BASE64 = Buffer.alloc(32, 7).toString("base64");
process.env.CREDENTIALS_ENCRYPTION_KEY = KEY_BASE64;

describe("credential encryption", () => {
  it("round-trips plaintext through AES-256-GCM", () => {
    const payload = JSON.stringify({ apiKey: "re_live_example_key", email: "sender@example.com" });
    const encrypted = encryptSecret(payload);
    expect(encrypted).not.toContain("re_live_example_key");
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted.split(".")).toHaveLength(4);
    expect(decryptSecret(encrypted)).toBe(payload);
  });

  it("uses a fresh IV for every encryption", () => {
    const first = encryptSecret("same secret");
    const second = encryptSecret("same secret");
    expect(first).not.toBe(second);
    expect(decryptSecret(first)).toBe("same secret");
    expect(decryptSecret(second)).toBe("same secret");
  });

  it("rejects tampered ciphertext or authentication tags", () => {
    const encrypted = encryptSecret("sensitive token");
    const parts = encrypted.split(".");
    const flip = (value: string) =>
      `${value.slice(0, 4)}${value.charAt(4) === "A" ? "B" : "A"}${value.slice(5)}`;

    const tamperedCiphertext = [parts[0], parts[1], parts[2], flip(parts[3])].join(".");
    expect(() => decryptSecret(tamperedCiphertext)).toThrow();

    const tamperedTag = [parts[0], parts[1], flip(parts[2]), parts[3]].join(".");
    expect(() => decryptSecret(tamperedTag)).toThrow();

    const tamperedIv = [parts[0], flip(parts[1]), parts[2], parts[3]].join(".");
    expect(() => decryptSecret(tamperedIv)).toThrow();
  });

  it("rejects malformed payloads", () => {
    expect(() => decryptSecret("not-a-valid-payload")).toThrow(/Unsupported/);
    expect(() => decryptSecret("v2.a.b.c")).toThrow(/Unsupported/);
  });

  it("accepts a 64-character hex key as well as base64", () => {
    const previous = process.env.CREDENTIALS_ENCRYPTION_KEY;
    try {
      process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 3).toString("hex");
      const encrypted = encryptSecret("hex key works");
      expect(decryptSecret(encrypted)).toBe("hex key works");
    } finally {
      process.env.CREDENTIALS_ENCRYPTION_KEY = previous;
    }
  });

  it("refuses a key that is not 32 bytes", () => {
    const previous = process.env.CREDENTIALS_ENCRYPTION_KEY;
    try {
      process.env.CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(16, 1).toString("base64");
      expect(() => encryptSecret("x")).toThrow(/32 bytes/);
    } finally {
      process.env.CREDENTIALS_ENCRYPTION_KEY = previous;
    }
  });
});

describe("crypto helpers", () => {
  it("generates URL-safe random tokens of the expected entropy", () => {
    const token = randomToken(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(randomToken(32)).not.toBe(token);
  });

  it("hashes and signs deterministically", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hmacSha256("message", "secret")).toBe(hmacSha256("message", "secret"));
    expect(hmacSha256("message", "secret")).not.toBe(hmacSha256("message", "other"));
  });

  it("compares strings in constant time", () => {
    expect(safeEqual("hello", "hello")).toBe(true);
    expect(safeEqual("hello", "hellp")).toBe(false);
    expect(safeEqual("hello", "hell")).toBe(false);
  });

  it("masks email local parts for display", () => {
    expect(maskEmail("aman@bracketzlab.com")).toBe("am**@bracketzlab.com");
    expect(maskEmail("a@example.com")).toBe("a**@example.com");
    expect(maskEmail("sales@example.com")).toBe("sa***@example.com");
    expect(maskEmail("not-an-email")).toBe("not-an-email");
  });
});
