/**
 * logger.ts
 *
 * A minimal, dependency-free structured logger. In a real production
 * system this would be swapped for pino/winston with log shipping, but
 * the interface (debug/info/warn/error) is designed to make that swap a
 * one-file change - nothing else in the codebase should import a logging
 * library directly.
 */

export enum LogLevel {
  Debug = 0,
  Info = 1,
  Warn = 2,
  Error = 3,
}

const LEVEL_NAMES: Record<LogLevel, string> = {
  [LogLevel.Debug]: "DEBUG",
  [LogLevel.Info]: "INFO",
  [LogLevel.Warn]: "WARN",
  [LogLevel.Error]: "ERROR",
};

function resolveConfiguredLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL || "info").toLowerCase();
  switch (raw) {
    case "debug":
      return LogLevel.Debug;
    case "warn":
      return LogLevel.Warn;
    case "error":
      return LogLevel.Error;
    default:
      return LogLevel.Info;
  }
}

class Logger {
  private readonly configuredLevel: LogLevel;
  private readonly scope: string;

  constructor(scope: string, configuredLevel: LogLevel = resolveConfiguredLevel()) {
    this.scope = scope;
    this.configuredLevel = configuredLevel;
  }

  /** Creates a child logger namespaced to a specific module, so log lines
   * can be traced back to their origin (e.g. "[Orchestrator]"). */
  child(scope: string): Logger {
    return new Logger(`${this.scope}:${scope}`, this.configuredLevel);
  }

  debug(message: string, meta?: unknown): void {
    this.write(LogLevel.Debug, message, meta);
  }

  info(message: string, meta?: unknown): void {
    this.write(LogLevel.Info, message, meta);
  }

  warn(message: string, meta?: unknown): void {
    this.write(LogLevel.Warn, message, meta);
  }

  error(message: string, meta?: unknown): void {
    this.write(LogLevel.Error, message, meta);
  }

  private write(level: LogLevel, message: string, meta?: unknown): void {
    if (level < this.configuredLevel) return;
    const prefix = `[${LEVEL_NAMES[level]}] [${this.scope}]`;
    if (meta !== undefined) {
      // eslint-disable-next-line no-console
      console.log(prefix, message, meta);
    } else {
      // eslint-disable-next-line no-console
      console.log(prefix, message);
    }
  }
}

export const rootLogger = new Logger("RestaurantAgent");
