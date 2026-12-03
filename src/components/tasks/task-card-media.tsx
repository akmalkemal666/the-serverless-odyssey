"use client";

import { CldImage } from "next-cloudinary";

const BLUR_DATA_URL =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAwIiBoZWlnaHQ9IjMzOCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZTRlNGU3Ii8+PC9zdmc+";

export interface TaskCardMediaProps {
  publicId?: string | null;
  title: string;
}

export function TaskCardMedia({ publicId, title }: TaskCardMediaProps) {
  if (!publicId) {
    return null;
  }

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-muted dark:bg-muted/40">
      <CldImage
        src={publicId}
        width={600}
        height={338}
        crop="fill"
        gravity="auto"
        format="auto"
        quality="auto"
        placeholder="blur"
        blurDataURL={BLUR_DATA_URL}
        alt={`Cover untuk ${title}`}
        className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
      />
    </div>
  );
}

