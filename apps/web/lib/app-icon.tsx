import { readFileSync } from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";

// Same mark as app/icon.svg; colors mirror --gp-bg (dark theme) in globals.css.
const BG = "#0a0604";
const svg = readFileSync(path.join(process.cwd(), "app/icon.svg"), "utf8");
const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

/** PNG app icon. `padding` is the share of the canvas kept clear (maskable icons need ~20%). */
export function appIcon(size: number, padding: number) {
  const inner = Math.round(size * (1 - padding * 2));
  return new ImageResponse(
    (
      <div tw="flex h-full w-full items-center justify-center" style={{ background: BG }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered by satori into a PNG, not the DOM */}
        <img src={src} width={inner} height={inner} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
