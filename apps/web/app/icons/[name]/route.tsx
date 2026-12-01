import { appIcon } from "@/lib/app-icon";

const ICONS = {
  "192.png": { size: 192, padding: 0.14 },
  "512.png": { size: 512, padding: 0.14 },
  "maskable-512.png": { size: 512, padding: 0.22 },
} as const;

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: RouteContext<"/icons/[name]">) {
  const icon = ICONS[(await params).name as keyof typeof ICONS];
  return appIcon(icon.size, icon.padding);
}
