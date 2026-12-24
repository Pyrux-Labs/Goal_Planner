import { readFile } from "node:fs/promises";
import { createSerwistRoute } from "@serwist/turbopack";

// Builds worker/sw.ts with esbuild-wasm and serves it at /serwist/sw.js.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "worker/sw.ts",
  additionalPrecacheEntries: [{ url: "/~offline", revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }],
  manifestTransforms: [
    // Not worth downloading ahead for everyone: the landing's pictures (the only .webp files), which nobody sees from
    // inside the app, and the error reporter, which can't send anything without a connection.
    async (entries) => {
      const kept = await Promise.all(
        entries.map(async (entry) => {
          if (entry.url.endsWith(".webp")) return [];
          const isSentry = entry.url.endsWith(".js") && (await readFile(entry.url, "utf8")).includes("sentry.javascript");
          return isSentry ? [] : [entry];
        }),
      );
      return { manifest: kept.flat(), warnings: [] };
    },
  ],
});
