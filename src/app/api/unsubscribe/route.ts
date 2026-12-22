import { NextResponse, type NextRequest } from "next/server";
import { processUnsubscribe } from "@/lib/email/unsubscribe";
import { getClientIp } from "@/lib/api";
import { logger, describeError } from "@/lib/logger";
import { getAppUrl } from "@/lib/env";

export const runtime = "nodejs";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlPage(title: string, message: string, status: number) {
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title><style>body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px}main{max-width:480px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;box-shadow:0 10px 30px rgba(15,23,42,.06)}h1{font-size:20px;margin:0 0 10px}p{line-height:1.6;color:#475569;margin:0}</style></head><body><main><h1>${safeTitle}</h1><p>${safeMessage}</p></main></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}

function looksLikeJson(req: NextRequest): boolean {
  const accept = req.headers.get("accept") || "";
  const contentType = req.headers.get("content-type") || "";
  return contentType.includes("application/json") || (accept.includes("application/json") && !contentType.includes("application/x-www-form-urlencoded"));
}

/**
 * GET only redirects to the human confirmation page. It never unsubscribes on
 * GET, so email security scanners cannot accidentally trigger it.
 */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const target = new URL("/unsubscribe", getAppUrl());
  if (token) target.searchParams.set("token", token);
  return NextResponse.redirect(target);
}

/**
 * Handles both:
 *  - RFC 8058 one-click unsubscribe: POST with form body "List-Unsubscribe=One-Click"
 *  - The confirmation page: POST JSON { token }
 */
export async function POST(req: NextRequest) {
  const contentType = (req.headers.get("content-type") || "").toLowerCase();
  const queryToken = req.nextUrl.searchParams.get("token") || "";
  let token = queryToken;
  let oneClick = false;
  let jsonRequest = contentType.includes("application/json");

  if (jsonRequest) {
    try {
      const body = (await req.json()) as { token?: string; source?: string };
      if (typeof body.token === "string" && body.token) token = body.token;
      if (body.source === "ONE_CLICK") oneClick = true;
    } catch {
      // validated below
    }
  } else if (contentType.includes("application/x-www-form-urlencoded")) {
    const text = await req.text().catch(() => "");
    const params = new URLSearchParams(text);
    if (params.get("List-Unsubscribe") === "One-Click") oneClick = true;
    if (params.get("token")) token = params.get("token") as string;
    if (params.get("source") === "ONE_CLICK" || params.get("source") === "one-click") oneClick = true;
  }

  // RFC 8058 providers POST to the List-Unsubscribe URL with the one-click body.
  if (contentType.includes("application/x-www-form-urlencoded") && req.url) {
    // no-op; detected through the body above
  }
  if (!token && oneClick) token = queryToken;

  const wantsJson = jsonRequest || looksLikeJson(req);

  if (!token) {
    const message = "This unsubscribe link is invalid or incomplete. Please use the link from the most recent email you received.";
    return wantsJson
      ? NextResponse.json({ error: { code: "BAD_REQUEST", message } }, { status: 400 })
      : htmlPage("Invalid unsubscribe link", message, 400);
  }

  try {
    const result = await processUnsubscribe({
      token,
      source: oneClick ? "ONE_CLICK" : "LINK",
      ipAddress: getClientIp(req),
      userAgent: req.headers.get("user-agent"),
    });
    logger.info("Unsubscribe processed", { organizationName: result.organizationName, source: oneClick ? "ONE_CLICK" : "LINK" });
    if (wantsJson) {
      return NextResponse.json({
        ok: true,
        email: result.email,
        organizationName: result.organizationName,
        alreadyUnsubscribed: result.alreadyUnsubscribed,
        message: result.alreadyUnsubscribed
          ? "You were already unsubscribed. No further emails will be sent to this address."
          : "You have been unsubscribed and will not receive further outreach emails from this sender.",
      });
    }
    return htmlPage(
      "You have been unsubscribed",
      `We have recorded your request for ${result.organizationName}. No further outreach emails will be sent to ${result.email}.`,
      200,
    );
  } catch (error) {
    logger.warn("Unsubscribe failed", { error: describeError(error) });
    const message =
      error instanceof Error && error.message
        ? error.message
        : "We could not process this unsubscribe request. Please try again.";
    const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : 400;
    return wantsJson
      ? NextResponse.json({ error: { code: "UNSUBSCRIBE_FAILED", message } }, { status })
      : htmlPage("Could not unsubscribe", message, status);
  }
}
