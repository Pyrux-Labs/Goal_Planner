/** The Pyrux night sky behind a page: full on landing/auth/onboarding, soft inside the app. */
export function StarField({ intensity = "full" }: { intensity?: "full" | "soft" }) {
  return (
    <div aria-hidden="true">
      <div className={`sky-nebula ${intensity === "soft" ? "opacity-60" : ""}`} />
      {intensity === "full" ? <div className="sky-stars" /> : null}
    </div>
  );
}
