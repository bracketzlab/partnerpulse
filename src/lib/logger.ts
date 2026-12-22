type LogLevel = "debug" | "info" | "warn" | "error";

interface LogFields {
  [key: string]: unknown;
}

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const MIN_LEVEL: LogLevel = process.env.NODE_ENV === "test" ? "error" : process.env.LOG_LEVEL === "debug" ? "debug" : "info";

function write(level: LogLevel, message: string, fields?: LogFields) {
  if (LEVELS[level] < LEVELS[MIN_LEVEL]) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "partnerpulse",
    message,
    ...(fields || {}),
  };
  const line = JSON.stringify(entry, (_key, value) => {
    if (value instanceof Error) {
      return { name: value.name, message: value.message, stack: value.stack };
    }
    if (typeof value === "bigint") return value.toString();
    return value;
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (message: string, fields?: LogFields) => write("debug", message, fields),
  info: (message: string, fields?: LogFields) => write("info", message, fields),
  warn: (message: string, fields?: LogFields) => write("warn", message, fields),
  error: (message: string, fields?: LogFields) => write("error", message, fields),
};

export function describeError(error: unknown) {
  if (error instanceof Error) {
    return { name: error.name, message: error.message, stack: error.stack };
  }
  return { message: String(error) };
}
