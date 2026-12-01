import { getTranslations } from "next-intl/server";
import { toggleKudos } from "@/lib/social-actions";

export async function KudosButton({
  itemId,
  toUserId,
  occurrence,
  count,
  given,
  name,
}: {
  itemId: string;
  toUserId: string;
  occurrence: string;
  count: number;
  given: boolean;
  name: string;
}) {
  const t = await getTranslations("social");
  return (
    <form action={toggleKudos}>
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="to_user_id" value={toUserId} />
      <input type="hidden" name="occurrence" value={occurrence} />
      <input type="hidden" name="on" value={given ? "0" : "1"} />
      <button
        type="submit"
        aria-pressed={given}
        aria-label={t("kudosLabel", { name, count })}
        className="flex h-9 min-w-11 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold text-muted hover:bg-raised aria-pressed:border-accent aria-pressed:text-accent-text"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 fill-current">
          <path d="M10 17s-6-3.8-6-8.3A3.4 3.4 0 0110 6.6a3.4 3.4 0 016 2.1C16 13.2 10 17 10 17z" />
        </svg>
        {count > 0 ? count : null}
      </button>
    </form>
  );
}
