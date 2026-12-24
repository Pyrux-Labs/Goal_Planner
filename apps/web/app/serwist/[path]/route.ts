import { readFile } from "node:fs/promises";
import { createSerwistRoute } from "@serwist/turbopack";

// Builds worker/sw.ts with esbuild-wasm and serves it at /serwist/sw.js.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  swSrc: "worker/sw.ts",
  additionalPrecacheEntries: [{ url: "/~offline", revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }],
  manifestTransforms: [
    // The error reporter can't send anything without a connection: not worth downloading it ahead for everyone.
    async (entries) => {
      const kept = await Promise.all(
        entries.map(async (entry) => {
          const isSentry = entry.url.endsWith(".js") && (await readFile(entry.url, "utf8")).includes("sentry.javascript");
          return isSentry ? [] : [entry];
        }),
      );
      return { manifest: kept.flat(), warnings: [] };
    },
  ],
});
