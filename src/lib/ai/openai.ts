import "server-only";
import { z } from "zod";
import { AppError, serviceUnavailable } from "@/lib/errors";
import {
  getAiProvider,
  getOpenAiApiKey,
  getOpenAiModel,
  getWebSearchToolType,
  isWebSearchEnabled,
} from "@/lib/env";
import { logger } from "@/lib/logger";
import type { ResearchSource } from "@/lib/ai/schemas";

export interface AiRuntime {
  provider: "openai" | "mock";
  model: string;
  webSearch: boolean;
}

export function getAiRuntime(organizationModel?: string | null): AiRuntime {
  const provider = getAiProvider();
  return {
    provider,
    model: provider === "mock" ? "mock-extractive-v1" : organizationModel?.trim() || getOpenAiModel(),
    webSearch: provider === "openai" && isWebSearchEnabled(),
  };
}

interface StructuredRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  model: string;
  webSearch: boolean;
  maxOutputTokens: number;
}

interface StructuredResponse {
  raw: unknown;
  text: string;
  citations: ResearchSource[];
  model: string;
  usage?: unknown;
}

function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && value.length <= 1500;
  } catch {
    return false;
  }
}

function collectCitations(payload: Record<string, unknown>): ResearchSource[] {
  const found = new Map<string, ResearchSource>();
  const add = (url: unknown, title: unknown) => {
    if (!isSafeHttpUrl(url) || found.has(url)) return;
    found.set(url, {
      url,
      title: typeof title === "string" && title.trim() ? title.trim().slice(0, 250) : new URL(url).hostname,
      type: "search",
    });
  };

  const visit = (node: unknown, depth = 0) => {
    if (!node || depth > 8) return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    if (typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const type = record.type;
    if (type === "url_citation" || type === "source" || type === "url") {
      add(record.url ?? (record.url_citation as Record<string, unknown> | undefined)?.url, record.title ?? (record.url_citation as Record<string, unknown> | undefined)?.title);
    }
    for (const key of ["sources", "annotations", "action", "output", "content", "results"]) {
      if (record[key]) visit(record[key], depth + 1);
    }
  };
  visit(payload);
  return Array.from(found.values()).slice(0, 12);
}

function collectOutputText(payload: Record<string, unknown>): { text: string; refusal: string | null } {
  const chunks: string[] = [];
  let refusal: string | null = null;
  const output = payload.output;
  if (Array.isArray(output)) {
    for (const item of output) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      if (record.type !== "message" || !Array.isArray(record.content)) continue;
      for (const content of record.content) {
        if (!content || typeof content !== "object") continue;
        const part = content as Record<string, unknown>;
        if ((part.type === "output_text" || part.type === "text") && typeof part.text === "string") {
          chunks.push(part.text);
        }
        if (part.type === "refusal" && typeof part.refusal === "string") refusal = part.refusal;
      }
    }
  }
  if (!chunks.length && typeof payload.output_text === "string") chunks.push(payload.output_text);
  return { text: chunks.join("\n").trim(), refusal };
}

function parseJsonFromText(text: string): unknown {
  let cleaned = text.trim();
  const fence = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) cleaned = fence[1].trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        // fallthrough
      }
    }
  }
  throw new AppError(502, "AI_INVALID_OUTPUT", "The AI returned an unreadable response. Please regenerate.");
}

async function postToOpenAI(body: Record<string, unknown>, apiKey: string): Promise<Response> {
  try {
    return await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(110_000),
      cache: "no-store",
    });
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    if (isTimeout) {
      throw new AppError(504, "AI_TIMEOUT", "The AI request timed out. Please try again.");
    }
    logger.error("OpenAI network error", { message: error instanceof Error ? error.message : String(error) });
    throw new AppError(502, "AI_PROVIDER_ERROR", "We could not reach OpenAI. Please try again shortly.");
  }
}

async function structuredResponse(request: StructuredRequest): Promise<StructuredResponse> {
  if (getAiProvider() === "mock") {
    throw new AppError(500, "AI_INTERNAL", "Mock AI provider should not call OpenAI.");
  }
  const apiKey = getOpenAiApiKey();
  if (!apiKey) {
    throw serviceUnavailable(
      "OpenAI is not configured. Add OPENAI_API_KEY to your environment (or set AI_PROVIDER=mock for local demos).",
    );
  }

  const baseBody: Record<string, unknown> = {
    model: request.model,
    instructions: request.system,
    input: request.user,
    max_output_tokens: request.maxOutputTokens,
    store: false,
    text: {
      format: {
        type: "json_schema",
        name: request.schemaName,
        strict: true,
        schema: request.schema,
      },
    },
  };

  const useWebSearch = request.webSearch;
  if (useWebSearch) {
    baseBody.tools = [{ type: getWebSearchToolType() }];
  }
  if (/^(gpt-5|o\d)/i.test(request.model)) {
    baseBody.reasoning = { effort: process.env.OPENAI_REASONING_EFFORT || "low" };
  }

  let response = await postToOpenAI(baseBody, apiKey);

  // If a web-search tool type is unavailable for this model/account, retry once
  // without the tool instead of failing the research job.
  if (!response.ok && useWebSearch && response.status === 400) {
    const errorBody = await response.text().catch(() => "");
    if (/tool|web_search|web search/i.test(errorBody)) {
      logger.warn("OpenAI rejected web search tool; retrying without it", { model: request.model });
      delete baseBody.tools;
      response = await postToOpenAI(baseBody, apiKey);
    } else {
      return handleOpenAiFailure(response.status, errorBody, request.model);
    }
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    return handleOpenAiFailure(response.status, errorBody, request.model);
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new AppError(502, "AI_INVALID_OUTPUT", "OpenAI returned an unreadable response. Please try again.");
  }

  const { text, refusal } = collectOutputText(payload);
  if (refusal) {
    throw new AppError(502, "AI_REFUSED", "The AI declined to complete this request. Review the prospect data and try again.");
  }
  if (!text) {
    const incomplete = (payload.incomplete_details as { reason?: string } | undefined)?.reason;
    throw new AppError(
      502,
      "AI_INVALID_OUTPUT",
      incomplete
        ? `The AI response was incomplete (${incomplete}). Try again or choose a shorter output.`
        : "OpenAI returned an empty response. Please try again.",
    );
  }

  return {
    raw: payload,
    text,
    citations: collectCitations(payload),
    model: typeof payload.model === "string" ? payload.model : request.model,
    usage: payload.usage,
  };
}

function handleOpenAiFailure(status: number, errorBody: string, model: string): never {
  let providerMessage = "";
  try {
    const parsed = JSON.parse(errorBody) as { error?: { message?: string; code?: string } };
    providerMessage = parsed.error?.message || "";
  } catch {
    providerMessage = errorBody.slice(0, 300);
  }
  logger.error("OpenAI request failed", { status, model, providerMessage: providerMessage.slice(0, 500) });

  if (status === 401 || status === 403) {
    throw serviceUnavailable("OpenAI rejected the API key or permissions. Check OPENAI_API_KEY and try again.");
  }
  if (status === 429) {
    throw new AppError(503, "AI_RATE_LIMITED", "OpenAI rate limit reached. Please wait a moment and try again.");
  }
  if (status === 404) {
    throw serviceUnavailable(`The configured OpenAI model (${model}) is not available for this account. Update OPENAI_MODEL.`);
  }
  if (status === 400) {
    throw new AppError(502, "AI_PROVIDER_ERROR", "OpenAI could not process this request. Check the configured model and try again.");
  }
  throw new AppError(502, "AI_PROVIDER_ERROR", "OpenAI is temporarily unavailable. Please try again shortly.");
}

export interface StructuredResult<T> {
  data: T;
  citations: ResearchSource[];
  model: string;
  text: string;
}

export async function callStructured<T>(
  request: StructuredRequest & { validator: z.ZodType<T, z.ZodTypeDef, unknown> },
): Promise<StructuredResult<T>> {
  const response = await structuredResponse(request);
  const parsed = parseJsonFromText(response.text);
  const validated = request.validator.safeParse(parsed);
  if (!validated.success) {
    logger.error("OpenAI structured output failed validation", {
      schema: request.schemaName,
      issues: validated.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    });
    throw new AppError(502, "AI_INVALID_OUTPUT", "The AI response did not match the expected structure. Please regenerate.");
  }
  return { data: validated.data, citations: response.citations, model: response.model, text: response.text };
}
