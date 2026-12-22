import { describe, expect, it } from "vitest";
import { signOAuthState, signUnsubscribeToken, verifyOAuthState, verifyUnsubscribeToken } from "@/lib/tokens";

process.env.AUTH_SECRET = "test-auth-secret-that-is-longer-than-32-characters";
process.env.UNSUBSCRIBE_SECRET = "test-unsubscribe-secret-long-enough";

describe("unsubscribe tokens", () => {
  it("signs and verifies a recipient id", () => {
    const token = signUnsubscribeToken("rec_abc123");
    expect(token.startsWith("rec_abc123.")).toBe(true);
    expect(verifyUnsubscribeToken(token)).toBe("rec_abc123");
  });

  it("rejects tampered, malformed and oversized tokens", () => {
    const token = signUnsubscribeToken("rec_abc123");
    const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
    expect(verifyUnsubscribeToken("")).toBeNull();
    expect(verifyUnsubscribeToken("no-dot")).toBeNull();
    expect(verifyUnsubscribeToken(`rec.${"a".repeat(400)}`)).toBeNull();
    expect(verifyUnsubscribeToken("different-id." + token.split(".")[1])).toBeNull();
  });

  it("cannot be forged with a different secret", () => {
    const token = signUnsubscribeToken("rec_abc123");
    const previous = process.env.UNSUBSCRIBE_SECRET;
    try {
      process.env.UNSUBSCRIBE_SECRET = "another-secret-that-is-long-enough";
      expect(verifyUnsubscribeToken(token)).toBeNull();
    } finally {
      process.env.UNSUBSCRIBE_SECRET = previous;
    }
  });
});

describe("OAuth state tokens", () => {
  const payload = {
    userId: "user_1",
    organizationId: "org_1",
    nonce: "nonce_123",
    exp: Date.now() + 60_000,
  };

  it("round-trips a valid state payload", () => {
    const state = signOAuthState(payload);
    const verified = verifyOAuthState(state);
    expect(verified).toEqual(payload);
  });

  it("rejects expired state", () => {
    const state = signOAuthState({ ...payload, exp: Date.now() - 1 });
    expect(verifyOAuthState(state)).toBeNull();
  });

  it("rejects tampered or malformed state", () => {
    const state = signOAuthState(payload);
    expect(verifyOAuthState(`${state.slice(0, -1)}A`)).toBeNull();
    expect(verifyOAuthState("")).toBeNull();
    expect(verifyOAuthState("abc")).toBeNull();
    expect(verifyOAuthState(`bad.${state.split(".")[1]}`)).toBeNull();
  });
});
