"use client";

import { motion } from "motion/react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

/** Horizontal swipe between days on touch screens (keys and links do the same). */
export function SwipeDay({ prev, next, children }: { prev: string; next: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <motion.div
      drag="x"
      dragDirectionLock
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.25}
      onDragEnd={(_e, info) => {
        if (info.offset.x < -80 || info.velocity.x < -500) router.push(`/?d=${next}` as Route);
        else if (info.offset.x > 80 || info.velocity.x > 500) router.push(`/?d=${prev}` as Route);
      }}
      className="touch-pan-y"
    >
      {children}
    </motion.div>
  );
}
