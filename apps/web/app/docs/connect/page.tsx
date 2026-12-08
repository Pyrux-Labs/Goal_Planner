import type { Metadata, Route } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Connect your AI",
  description: "Use Goal Planner from Claude, ChatGPT, Gemini CLI, Cursor or your own scripts.",
};

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-panel bg-surface p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const Code = ({ children }: { children: string }) => (
  // Long lines scroll sideways: focusable so the keyboard can scroll them too.
  <pre tabIndex={0} className="overflow-x-auto rounded-control bg-raised p-3 tabular text-xs leading-relaxed focus-visible:outline-2 focus-visible:outline-accent">
    <code>{children}</code>
  </pre>
);

export default async function ConnectGuide() {
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "www.goalplanner.com.ar"}`;
  const mcp = `${origin}/mcp`;
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-5 px-5 pt-6 pb-16">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-semibold tracking-tight sm:text-hero">Connect your AI</h1>
        <p className="text-sm text-muted">
          Goal Planner speaks MCP at <code className="tabular">{mcp}</code>. Clients that support OAuth ask you to sign in and choose
          read-only or read and write. Others use a personal token from{" "}
          <Link href={"/settings/connections" as Route} className="font-semibold text-accent-text">
            Settings → Connections
          </Link>
          . Everything an AI changes shows up there with an undo button. There is also a{" "}
          <Link href={"/docs/api" as Route} className="font-semibold text-accent-text">
            REST API
          </Link>
          .
        </p>
      </div>

      <Block title="Claude (claude.ai, desktop, mobile)">
        <p className="text-sm text-muted">Settings → Connectors → Add custom connector. Paste the URL and sign in when asked.</p>
        <Code>{mcp}</Code>
      </Block>

      <Block title="ChatGPT">
        <p className="text-sm text-muted">
          Settings → Apps &amp; Connectors → Advanced → Developer mode on. Then Create → paste the URL, authentication OAuth.
        </p>
        <Code>{mcp}</Code>
      </Block>

      <Block title="Gemini CLI">
        <p className="text-sm text-muted">In ~/.gemini/settings.json, then run /mcp auth goal-planner inside Gemini CLI.</p>
        <Code>{JSON.stringify({ mcpServers: { "goal-planner": { httpUrl: mcp } } }, null, 2)}</Code>
      </Block>

      <Block title="Claude Code">
        <p className="text-sm text-muted">With OAuth (opens the browser) or with a personal token:</p>
        <Code>{`claude mcp add --transport http goal-planner ${mcp}\n\n# or\nclaude mcp add --transport http goal-planner ${mcp} \\\n  --header "Authorization: Bearer gp_…"`}</Code>
      </Block>

      <Block title="Cursor">
        <p className="text-sm text-muted">In ~/.cursor/mcp.json:</p>
        <Code>{JSON.stringify({ mcpServers: { "goal-planner": { url: mcp, headers: { Authorization: "Bearer gp_…" } } } }, null, 2)}</Code>
      </Block>

      <Block title="Scripts and personal assistants">
        <p className="text-sm text-muted">Any HTTP client works. Writes accept an Idempotency-Key header and return an action_id you can undo.</p>
        <Code>{`curl -s "${origin}/api/v1/agenda?from=2027-01-04&to=2027-01-10" \\\n  -H "Authorization: Bearer gp_…"\n\ncurl -s -X POST "${origin}/api/v1/items" \\\n  -H "Authorization: Bearer gp_…" -H "Content-Type: application/json" \\\n  -H "Idempotency-Key: $(uuidgen)" \\\n  -d '{"text": "gym lunes miércoles y viernes 7am"}'`}</Code>
      </Block>
    </main>
  );
}
