import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

type Tree = { [key: string]: string | Tree };

function keys(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [`${prefix}${k}`] : keys(v, `${prefix}${k}.`)));
}

/** ICU placeholders like {name} or <link>, so a translation can't drop one. */
function placeholders(text: string): string[] {
  // Argument names come right after "{" and before "," or "}"; plural branches ("one {# día}") are free text.
  const names = [...text.matchAll(/(?<!(?:=\d+|zero|one|two|few|many|other)\s)\{(\w+)(?=[,}])|<(\w+)>/g)].map((m) => m[1] ?? m[2] ?? "");
  return [...new Set(names)].filter((n) => !/^[^\x00-\x7f]|[^\w]/.test(n)).sort();
}

function flat(tree: Tree, prefix = ""): Map<string, string> {
  return new Map(
    Object.entries(tree).flatMap(([k, v]) => (typeof v === "string" ? [[`${prefix}${k}`, v] as const] : [...flat(v, `${prefix}${k}.`)])),
  );
}

describe("messages", () => {
  it("es and en have the same keys", () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });

  it("es and en use the same placeholders", () => {
    const esFlat = flat(es);
    const mismatched = [...flat(en)].filter(([k, v]) => placeholders(v).join() !== placeholders(esFlat.get(k) ?? "").join()).map(([k]) => k);
    expect(mismatched).toEqual([]);
  });
});
