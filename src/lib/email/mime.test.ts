import { describe, expect, it } from "vitest";
import {
  bodyToHtml,
  buildFooter,
  buildGmailRawMessage,
  buildOutboundContent,
  encodeHeaderWord,
  escapeHtml,
  formatFromHeader,
  sanitizeHeaderValue,
} from "@/lib/email/mime";

const footerInput = {
  organizationName: "BracketzLab",
  senderCompanyName: "BracketzLab Pty Ltd",
  complianceAddress: "Level 1, 123 George Street, Sydney NSW 2000, Australia",
  supportEmail: "hello@bracketzlab.com",
  unsubscribeUrl: "https://app.example.com/unsubscribe?token=abc",
};

describe("email MIME helpers", () => {
  it("escapes HTML metacharacters", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });

  it("strips CR/LF from header values to prevent header injection", () => {
    expect(sanitizeHeaderValue("Hello\r\nBcc: victim@example.com")).toBe("Hello Bcc: victim@example.com");
  });

  it("encodes non-ASCII header words and leaves ASCII untouched", () => {
    expect(encodeHeaderWord("Plain subject")).toBe("Plain subject");
    expect(encodeHeaderWord("Café follow-up")).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
    const encoded = encodeHeaderWord("Café follow-up");
    const base64 = encoded.replace(/^=\?UTF-8\?B\?/, "").replace(/\?=$/, "");
    expect(Buffer.from(base64, "base64").toString("utf8")).toBe("Café follow-up");
  });

  it("formats the From header safely", () => {
    expect(formatFromHeader("Aman at BracketzLab", "sender@example.com")).toBe("Aman at BracketzLab <sender@example.com>");
    expect(formatFromHeader('Aman "Ops"', "sender@example.com")).toBe("Aman Ops <sender@example.com>");
  });

  it("includes sender, address, support email and unsubscribe URL in the footer", () => {
    const footer = buildFooter(footerInput);
    expect(footer.text).toContain(footerInput.complianceAddress);
    expect(footer.text).toContain(footerInput.unsubscribeUrl);
    expect(footer.text).toContain(footerInput.supportEmail);
    expect(footer.html).toContain(escapeHtml(footerInput.complianceAddress));
    expect(footer.html).toContain(`href="${escapeHtml(footerInput.unsubscribeUrl)}"`);
    expect(footer.html).toContain("Unsubscribe");
  });

  it("renders body paragraphs as escaped HTML", () => {
    const html = bodyToHtml("Hello <Team>,\n\nFirst paragraph.\nSecond line.\n\nThird.");
    expect(html).toContain("Hello &lt;Team&gt;,");
    expect(html).toContain("First paragraph.<br />Second line.");
    expect(html.match(/<p /g)).toHaveLength(3);
  });

  it("appends the compliance footer to both text and HTML variants", () => {
    const content = buildOutboundContent({ body: "Hi there,\n\nQuick question.", footer: footerInput });
    expect(content.text).toBe(`Hi there,\n\nQuick question.\n\n${content.footerText}`);
    expect(content.footerText).toContain(footerInput.unsubscribeUrl);
    expect(content.html).toContain("Hi there,");
    expect(content.html).toContain(footerInput.complianceAddress);
    expect(content.html).toContain(footerInput.unsubscribeUrl);
  });

  it("builds a Gmail raw message with unsubscribe headers", () => {
    const raw = buildGmailRawMessage({
      fromName: "Aman at BracketzLab",
      fromEmail: "sender@example.com",
      to: "person@prospect.com",
      subject: "Quick question about dispatch",
      text: "Hello,\n\nBody line.",
      unsubscribeUrl: footerInput.unsubscribeUrl,
      date: new Date("2026-01-02T03:04:05Z"),
    });
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    expect(decoded).toContain("From: Aman at BracketzLab <sender@example.com>");
    expect(decoded).toContain("To: <person@prospect.com>");
    expect(decoded).toContain("List-Unsubscribe: <https://app.example.com/unsubscribe?token=abc>");
    expect(decoded).toContain("List-Unsubscribe-Post: List-Unsubscribe=One-Click");
    expect(decoded).toContain("Auto-Submitted: auto-generated");
    expect(decoded).toContain("Date: Fri, 02 Jan 2026 03:04:05 GMT");
    expect(decoded).toContain("Subject: Quick question about dispatch");
    const body = decoded.split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Hello,\n\nBody line.");
  });
});
