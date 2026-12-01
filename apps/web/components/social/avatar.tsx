import { serverEnv } from "@/lib/env";

const SIZES = { sm: "size-9 text-sm", md: "size-12 text-base", lg: "size-20 text-2xl" } as const;

/** Public avatar (the bucket is public) or initials. */
export function Avatar({ path, name, size = "sm" }: { path: string | null; name: string; size?: keyof typeof SIZES }) {
  const initials = name.replace(/^@/, "").slice(0, 2).toUpperCase();
  if (path) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny Storage images, no optimizer needed
      <img
        src={`${serverEnv.supabaseUrl}/storage/v1/object/public/avatars/${path}`}
        alt=""
        className={`${SIZES[size]} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span aria-hidden="true" className={`${SIZES[size]} grid shrink-0 place-items-center rounded-full bg-raised font-semibold text-muted`}>
      {initials}
    </span>
  );
}
