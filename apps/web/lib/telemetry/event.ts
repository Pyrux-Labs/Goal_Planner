import type { ErrorEvent } from "@sentry/nextjs";

/**
 * What an error report may say: which screen or operation failed and where in
 * the code. Never who it happened to, nor anything they wrote.
 */

const MAX_MESSAGE = 500;

/** Takes addresses, ids, tokens, query strings and quoted values out of an error message. */
export function scrub(text: string): string {
  return (
    text
      .slice(0, MAX_MESSAGE)
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
      .replace(/(https?:\/\/[^\s?"'()]+)\?[^\s"'()]*/g, "$1")
      // JSON.parse quotes the text it could not read.
      .replace(/, (\.\.\.)?".*"(\.\.\.)? is not valid JSON/s, ", [text] is not valid JSON")
      // Postgres quotes the rejected value after a colon.
      .replace(/: (\\?")(?:(?!\1).)*\1?/gs, ': "[value]"')
      .replace(/[\w-]{32,}/g, (word) => (/\d/.test(word) ? "[id]" : word))
  );
}

/** "/items/<id>/people" → "/items": the rest of a path can be an id, a name or an invitation. */
export const screenOf = (pathname: string) => `/${pathname.split("/")[1] ?? ""}`;

/** The document's own address shows up in stack frames; bundle files are the only paths worth keeping. */
function cleanFile(file: string): string {
  if (!/^https?:/.test(file) || file.includes("/_next/")) return file;
  const url = new URL(file);
  return url.origin + screenOf(url.pathname);
}

/** Last step before a report leaves (browser and server). */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = scrub(exception.value);
    for (const frame of exception.stacktrace?.frames ?? []) {
      if (frame.filename) frame.filename = cleanFile(frame.filename);
    }
  }
  return event;
}

/** The SDK's automatic data, all off. */
export const NO_DATA = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
};

/** Extensions and injected scripts fail inside our pages too: ours are the ones that went through the bundle. */
export const isOurs = (error: unknown): error is Error => error instanceof Error && (error.stack ?? "").includes("/_next/");

const CONNECTION = /^(Failed to fetch(?! dynamically)|Load failed|NetworkError|network error|A network error|The network connection was lost|The Internet connection appears)/i;

/** Not worth a report: what the server already sent (it carries a digest), a lost connection, a cancelled request. */
export function worthReporting(error: Error & { digest?: string }): boolean {
  return !error.digest && error.name !== "AbortError" && !CONNECTION.test(error.message);
}

/** Anything can be thrown. Of a plain object only the code and the message are kept: the rest can quote user data. */
export function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value !== "object" || value === null) return new Error(String(value));
  const { code, message } = value as { code?: unknown; message?: unknown };
  return new Error([code, message].filter((part) => typeof part === "string").join(" ") || "Unknown error");
}

/** True when `key` already came up in the last `quietMs`: one failure that repeats is one report. */
export function createThrottle(quietMs: number, maxKeys = 200) {
  const last = new Map<string, number>();
  return (key: string, now = Date.now()): boolean => {
    const before = last.get(key);
    if (before !== undefined && now - before < quietMs) return true;
    if (last.size >= maxKeys) last.clear();
    last.set(key, now);
    return false;
  };
}
