"use client";

import { useState } from "react";
import { skinEmoji } from "@/lib/petPresentation";
import { cn } from "@/lib/ui";

type PetImageProps = {
  skin: string;
  name: string;
  imagePath?: string | null;
  className?: string;
  emojiClassName?: string;
};

export function PetImage({ skin, name, imagePath, className, emojiClassName }: PetImageProps) {
  const [failed, setFailed] = useState(false);
  const src = imagePath?.trim() || `/pets/default/${skin}.png`;

  if (failed) {
    return (
      <div
        className={cn(
          "grid aspect-square place-items-center rounded-[28%] border-4 border-white/80 bg-white/65 text-7xl shadow-soft",
          emojiClassName,
          className
        )}
        role="img"
        aria-label={name}
      >
        {skinEmoji[skin] ?? skinEmoji.default}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      className={cn("aspect-square object-contain drop-shadow-[0_18px_18px_rgba(32,31,47,0.18)]", className)}
      onError={() => setFailed(true)}
    />
  );
}
