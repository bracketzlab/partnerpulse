/**
 * PartnerPulse background worker.
 *
 * Run continuously:   npm run worker
 * Run a single tick:  npm run worker:once
 *
 * Handles queued AI research/email jobs, campaign email sending with rate
 * controls and Gmail reply/bounce synchronisation.
 */
import { PrismaClient } from "@prisma/client";
import { runWorkerOnce } from "../src/lib/queue/worker";

const once = process.argv.includes("--once");
const pollInterval = Math.max(1000, Number(process.env.WORKER_POLL_INTERVAL_MS || 15000));
const verifyDb = new PrismaClient();

function log(message: string, fields?: Record<string, unknown>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), service: "partnerpulse-worker", message, ...(fields || {}) }));
}

async function main() {
  if (once) {
    const result = await runWorkerOnce();
    log("Worker tick completed", result as unknown as Record<string, unknown>);
    return;
  }

  let stopping = false;
  const stop = (signal: string) => {
    if (stopping) return;
    stopping = true;
    log("Shutdown signal received; finishing current tick", { signal });
  };
  process.on("SIGINT", () => stop("SIGINT"));
  process.on("SIGTERM", () => stop("SIGTERM"));

  log("PartnerPulse worker started", { pollIntervalMs: pollInterval, workerId: process.env.WORKER_ID || `worker-${process.pid}` });

  while (!stopping) {
    const started = Date.now();
    try {
      const result = await runWorkerOnce();
      const activity =
        (result.jobs?.processed ?? 0) > 0 ||
        (result.campaigns?.processed ?? 0) > 0 ||
        (result.replies?.replies ?? 0) > 0 ||
        (result.replies?.bounces ?? 0) > 0 ||
        result.errors.length > 0;
      if (activity) log("Worker tick", { ...(result as unknown as Record<string, unknown>), durationMs: Date.now() - started });
    } catch (error) {
      log("Worker tick crashed", { error: error instanceof Error ? error.message : String(error) });
    }

    // Sleep in short slices so shutdown signals are handled promptly.
    const sleepUntil = Date.now() + pollInterval;
    while (!stopping && Date.now() < sleepUntil) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(500, sleepUntil - Date.now())));
    }
  }
  log("PartnerPulse worker stopped");
}

main()
  .catch((error) => {
    console.error("Fatal worker error", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await verifyDb.$disconnect().catch(() => undefined);
    setTimeout(() => process.exit(process.exitCode ?? 0), 50);
  });
