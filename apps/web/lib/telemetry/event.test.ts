import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { createThrottle, isOurs, screenOf, scrub, scrubEvent, toError, worthReporting } from "./event";

describe("scrub", () => {
  it.each([
    ["User ana.perez+1@example.com not found", "User [email] not found"],
    ["fetch https://x.supabase.co/rest/v1/items?title=eq.Doctor failed", "fetch https://x.supabase.co/rest/v1/items failed"],
    ["No item 3f2b8c1e-9d4a-4f6b-8a1c-2e5d7f9b0c3a", "No item [id]"],
    ['invalid input syntax for type uuid: "my secret note"', 'invalid input syntax for type uuid: "[value]"'],
    ['Unexpected token \'M\', "My secret"... is not valid JSON', "Unexpected token 'M', [text] is not valid JSON"],
    ["Cannot read properties of undefined (reading 'title')", "Cannot read properties of undefined (reading 'title')"],
    ['relation "items" does not exist', 'relation "items" does not exist'],
  ])("%s", (message, expected) => {
    expect(scrub(message)).toBe(expected);
  });

  it("cuts long messages", () => {
    expect(scrub("a b ".repeat(1000)).length).toBeLessThanOrEqual(500);
  });
});

it("keeps only the screen of a path", () => {
  expect(screenOf("/items/3f2b8c1e/people")).toBe("/items");
  expect(screenOf("/u/ana")).toBe("/u");
  expect(screenOf("/")).toBe("/");
});

it("cleans the messages and the addresses in the stack of a report", () => {
  const event: ErrorEvent = {
    type: undefined,
    exception: {
      values: [
        {
          type: "Error",
          value: "No user ana@example.com",
          stacktrace: { frames: [{ filename: "https://goalplanner.test/i/secret-invite?x=1" }, { filename: "https://goalplanner.test/_next/static/chunks/a.js" }] },
        },
      ],
    },
  };
  const [exception] = scrubEvent(event).exception?.values ?? [];
  expect(exception?.value).toBe("No user [email]");
  expect(exception?.stacktrace?.frames?.map((frame) => frame.filename)).toEqual([
    "https://goalplanner.test/i",
    "https://goalplanner.test/_next/static/chunks/a.js",
  ]);
});

it("only takes errors that went through our bundle", () => {
  const withStack = (stack: string) => Object.assign(new Error("x"), { stack });
  expect(isOurs(withStack("Error: x\n    at a (https://goalplanner.test/_next/static/chunks/a.js:1:2)"))).toBe(true);
  expect(isOurs(withStack("Error: x\n    at a (chrome-extension://abc/content.js:1:2)"))).toBe(false);
  expect(isOurs("Script error.")).toBe(false);
});

it("leaves out what the server already sent, lost connections and cancelled requests", () => {
  expect(worthReporting(new Error("x is not a function"))).toBe(true);
  expect(worthReporting(new TypeError("Failed to fetch dynamically imported module: https://x/_next/a.js"))).toBe(true);
  expect(worthReporting(Object.assign(new Error("An error occurred"), { digest: "123" }))).toBe(false);
  expect(worthReporting(new TypeError("Failed to fetch"))).toBe(false);
  expect(worthReporting(new DOMException("The user aborted a request.", "AbortError"))).toBe(false);
});

it("keeps the code and the message of thrown objects, nothing else", () => {
  expect(toError({ code: "23505", message: "duplicate key", details: "Key (email)=(ana@example.com) already exists." }).message).toBe("23505 duplicate key");
  expect(toError("plain text").message).toBe("plain text");
  expect(toError({}).message).toBe("Unknown error");
});

it("silences a repeated failure until the quiet time is over", () => {
  const isRepeat = createThrottle(1000);
  expect(isRepeat("a", 0)).toBe(false);
  expect(isRepeat("a", 999)).toBe(true);
  expect(isRepeat("b", 999)).toBe(false);
  expect(isRepeat("a", 1000)).toBe(false);
});
