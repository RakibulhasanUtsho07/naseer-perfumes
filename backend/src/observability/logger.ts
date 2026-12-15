export type LogFields = Record<string, string | number | boolean | null | undefined>;
export type LogLevel = "silent" | "error" | "warn" | "info";

const priority: Record<LogLevel, number> = { silent: 4, error: 0, warn: 1, info: 2 };

export interface Logger {
  info(fields: LogFields, event: string): void;
  warn(fields: LogFields, event: string): void;
  error(fields: LogFields, event: string): void;
}

export function createLogger(level: LogLevel): Logger {
  function write(current: Exclude<LogLevel, "silent">, fields: LogFields, event: string): void {
    if (priority[current] > priority[level]) return;
    // Never pass request bodies, tokens, phone numbers, addresses or payment payloads to this logger.
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      level: current,
      event,
      ...fields,
    });
    if (current === "error") console.error(line);
    else if (current === "warn") console.warn(line);
    else console.info(line);
  }

  return {
    info: (fields, event) => write("info", fields, event),
    warn: (fields, event) => write("warn", fields, event),
    error: (fields, event) => write("error", fields, event),
  };
}
