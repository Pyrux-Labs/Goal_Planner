import { describe, expect, it } from "vitest";
import { isLocale, localeFromAcceptLanguage } from "./config";

describe("localeFromAcceptLanguage", () => {
  it("defaults to Spanish without a header", () => {
    expect(localeFromAcceptLanguage(null)).toBe("es");
    expect(localeFromAcceptLanguage("")).toBe("es");
  });

  it("takes the first supported language in order", () => {
    expect(localeFromAcceptLanguage("en-NZ,en;q=0.9")).toBe("en");
    expect(localeFromAcceptLanguage("es-AR,es;q=0.9,en;q=0.8")).toBe("es");
    expect(localeFromAcceptLanguage("fr-FR,fr;q=0.9,en;q=0.5")).toBe("en");
  });

  it("falls back to Spanish when nothing matches", () => {
    expect(localeFromAcceptLanguage("de-DE,fr;q=0.8")).toBe("es");
  });
});

describe("isLocale", () => {
  it("only accepts supported locales", () => {
    expect(isLocale("es")).toBe(true);
    expect(isLocale("en")).toBe(true);
    expect(isLocale("pt")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
