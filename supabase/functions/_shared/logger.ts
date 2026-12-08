type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  level: LogLevel;
  fn: string;
  msg: string;
  [key: string]: unknown;
}

export function createLogger(fn: string) {
  const log = (level: LogLevel, msg: string, extra?: Record<string, unknown>) => {
    const entry: LogEntry = {
      level,
      fn,
      msg,
      ts: new Date().toISOString(),
      ...extra,
    };
    // Supabase captures stdout as structured logs when JSON
    console.log(JSON.stringify(entry));
  };

  return {
    info: (msg: string, extra?: Record<string, unknown>) => log("info", msg, extra),
    warn: (msg: string, extra?: Record<string, unknown>) => log("warn", msg, extra),
    error: (msg: string, extra?: Record<string, unknown>) => log("error", msg, extra),
  };
}
