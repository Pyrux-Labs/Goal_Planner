import { describe, expect, it } from "vitest";
import { isPushEndpoint } from "./push-hosts";

describe("isPushEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://jmt17.google.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-bl2p.notify.windows.com/w/?token=abc",
  ])("takes a browser's push service: %s", (endpoint) => {
    expect(isPushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://user@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com.evil.test/abc",
    "https://evilpush.apple.com/abc",
    "https://evil.test/?x=.push.apple.com",
    "https://127.0.0.1/abc",
    "not a url",
  ])("refuses anything else: %s", (endpoint) => {
    expect(isPushEndpoint(endpoint)).toBe(false);
  });
});
