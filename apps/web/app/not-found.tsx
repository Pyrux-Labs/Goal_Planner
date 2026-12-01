import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-bold tracking-tight">404</h1>
      <Link href="/" className="text-accent-text underline underline-offset-4">
        Goal Planner
      </Link>
    </main>
  );
}
