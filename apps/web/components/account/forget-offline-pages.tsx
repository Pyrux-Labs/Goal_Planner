"use client";

import { useEffect } from "react";
import { dropOfflinePages } from "@/lib/offline-pages";

/**
 * Nobody is signed in on the screens that use this: whatever way the session ended (sign out, account
 * deleted, expired), the pages kept for offline use go with it. Browser storage, not data for render.
 */
export function ForgetOfflinePages() {
  useEffect(() => {
    void dropOfflinePages();
  }, []);
  return null;
}
