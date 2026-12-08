import Link from "next/link";
import { useId } from "react";

/** The mark: a goal ring with a star breaking out of it, in the ember gradient. */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  // Unique per instance: a fixed id breaks when the first copy sits in a hidden (display: none) sidebar.
  const id = `gp-ember-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--gp-ember-1)" />
          <stop offset="0.45" stopColor="var(--gp-ember-2)" />
          <stop offset="1" stopColor="var(--gp-ember-3)" />
        </linearGradient>
      </defs>
      <path d="M29.82 24.08A12 12 0 1 1 20.08 10.18" fill="none" stroke={`url(#${id})`} strokeWidth="4" strokeLinecap="round" />
      <circle cx="18" cy="22" r="3.6" fill={`url(#${id})`} />
      <path d="M30 1.5Q31.1 9.9 38.5 11Q31.1 12.1 30 20.5Q28.9 12.1 21.5 11Q28.9 9.9 30 1.5Z" fill={`url(#${id})`} />
    </svg>
  );
}

interface LogoProps {
  /** Where it goes: the landing for visitors, Today inside the app. */
  href?: "/";
  size?: "sm" | "md" | "lg";
  /** Hide the wordmark (collapsed sidebar). */
  markOnly?: boolean;
  label?: string;
}

const SIZES = {
  sm: { mark: "size-8", text: "text-base" },
  md: { mark: "size-10", text: "text-lg" },
  lg: { mark: "size-12", text: "text-2xl" },
} as const;

/** Mark + wordmark, always a link home. */
export function Logo({ href = "/", size = "md", markOnly = false, label = "Goal Planner" }: LogoProps) {
  const s = SIZES[size];
  return (
    <Link href={href} aria-label={label} className="group inline-flex items-center gap-2.5 rounded-control">
      <LogoMark className={`${s.mark} shrink-0 transition-transform duration-300 ease-out-expo group-hover:-rotate-12`} />
      {markOnly ? null : (
        <span className={`font-display font-semibold tracking-tight whitespace-nowrap text-text ${s.text}`}>
          Goal Planner
        </span>
      )}
    </Link>
  );
}
