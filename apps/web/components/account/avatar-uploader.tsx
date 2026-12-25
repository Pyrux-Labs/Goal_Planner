"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { setAvatar } from "@/lib/account-actions";
import { getBrowserClient } from "@/lib/supabase/browser";

const SIZE = 256;

/** Center-crops and resizes to 256×256 WebP in the browser before uploading. */
async function toWebp(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = new OffscreenCanvas(SIZE, SIZE);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  return canvas.convertToBlob({ type: "image/webp", quality: 0.85 });
}

interface AvatarUploaderProps {
  userId: string;
  avatarUrl: string | null;
  initials: string;
  supabaseUrl: string;
  supabaseKey: string;
}

export function AvatarUploader({ userId, avatarUrl, initials, supabaseUrl, supabaseKey }: AvatarUploaderProps) {
  const t = useTranslations("settings");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setFailed(false);
    startTransition(async () => {
      try {
        const blob = await toWebp(file);
        const path = `${userId}/avatar-${String(Date.now())}.webp`;
        const supabase = await getBrowserClient(supabaseUrl, supabaseKey);
        const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp" });
        if (error) throw error;
        const result = await setAvatar(path);
        if (result.error) throw new Error(result.error);
      } catch {
        setFailed(true);
      }
    });
  };

  return (
    <div className="flex items-center gap-4">
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- 256 px WebP from Storage, already optimized
        <img src={avatarUrl} alt="" width={64} height={64} className="size-16 rounded-full object-cover" />
      ) : (
        <span aria-hidden="true" className="flex size-16 items-center justify-center rounded-full bg-raised text-lg font-semibold text-muted">
          {initials}
        </span>
      )}
      <div className="flex flex-col gap-1">
        <label className="w-fit cursor-pointer rounded-control border border-line px-3 py-2 text-sm font-semibold hover:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-accent">
          {t("avatarChange")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={pending}
            onChange={(e) => onFile(e.currentTarget.files?.[0])}
          />
        </label>
        <p className="text-xs text-faint">{t("avatarHint")}</p>
        {failed ? <FormAlert>{te("upload")}</FormAlert> : null}
      </div>
    </div>
  );
}
