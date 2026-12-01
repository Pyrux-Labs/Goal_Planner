import { createHash } from "node:crypto";

/** Feed tokens are stored only as their SHA-256 (hex). */
export const hashFeedToken = (token: string) => createHash("sha256").update(token).digest("hex");
