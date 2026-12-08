"use client";

import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

/** Small bottom message, announced politely. Render it with `message` null to hide. */
export function Toast({ message, onClose }: { message: ReactNode; onClose: () => void }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-36 z-30 flex justify-center px-4 sm:bottom-8">
      <AnimatePresence>
        {message ? (
          <motion.button
            type="button"
            onClick={onClose}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto rounded-control bg-overlay px-4 py-3 text-sm font-medium text-text shadow-pop"
          >
            {message}
          </motion.button>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
