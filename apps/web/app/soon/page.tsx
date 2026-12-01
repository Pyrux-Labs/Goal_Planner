import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function SoonPage() {
  return <ComingSoon />;
}
