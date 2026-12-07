/** Progress as an ember-filled track (native <progress>, so it is announced). */
export function EmberBar({ value, label, size = "sm" }: { value: number; label: string; size?: "sm" | "lg" }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <progress
      aria-label={label}
      max={100}
      value={percent}
      className={`block w-full appearance-none overflow-hidden rounded-full bg-overlay [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-ember [&::-webkit-progress-bar]:bg-overlay [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-ember ${
        size === "lg" ? "h-2.5" : "h-1.5"
      }`}
    />
  );
}
