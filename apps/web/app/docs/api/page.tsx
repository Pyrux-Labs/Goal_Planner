import type { Metadata } from "next";
import { headers } from "next/headers";

export const metadata: Metadata = { title: "API reference" };

// Scalar's standalone bundle, pinned; it renders the OpenAPI document the API generates.
const SCALAR = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.79.0";

export default async function ApiDocsPage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <main id="main">
      <h1 className="sr-only">Goal Planner API</h1>
      <script id="api-reference" data-url="/api/v1/openapi.json" data-configuration={JSON.stringify({ withDefaultFonts: false, hideClientButton: true, showDeveloperTools: "never", agent: { disabled: true }, darkMode: true })} nonce={nonce} />
      <script src={SCALAR} nonce={nonce} async />
    </main>
  );
}
