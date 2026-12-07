import { describe, expect, it, vi } from "vitest";

vi.mock("expo-constants", () => ({ default: {} }));
vi.mock("expo-device", () => ({}));
vi.mock("expo-notifications", () => ({ setNotificationHandler: () => undefined, addNotificationResponseReceivedListener: () => undefined }));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("./supabase", () => ({ supabase: {} }));

const { dateFromUrl } = await import("./push");

describe("dateFromUrl", () => {
  it("reads the day a reminder points to", () => {
    expect(dateFromUrl("/?d=2026-12-07")).toBe("2026-12-07");
    expect(dateFromUrl("/items/abc/people")).toBeNull();
    expect(dateFromUrl(undefined)).toBeNull();
  });
});
