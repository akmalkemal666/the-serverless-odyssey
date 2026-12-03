"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { CldUploadWidget } from "next-cloudinary";
import {
  CheckCircle2,
  Image as ImageIcon,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";

export interface MediaUploadWidgetProps {
  onUploadSuccess: (publicId: string, secureUrl: string) => void;
  currentPublicId?: string | null;
  currentPreviewUrl?: string | null;
  onRemove?: () => void;
}

const UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "tasks_preset";

function resolveFallbackPreviewUrl(
  publicId: string | null | undefined,
  previewUrl: string | null | undefined
): string | null {
  if (previewUrl) return previewUrl;
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  if (publicId && cloudName) {
    return `https://res.cloudinary.com/${cloudName}/image/upload/c_fill,w_160,h_160,q_auto,f_auto/${publicId}`;
  }
  return null;
}

export function MediaUploadWidget({
  onUploadSuccess,
  currentPublicId,
  currentPreviewUrl,
  onRemove,
}: MediaUploadWidgetProps) {
  const onSuccessRef = useRef(onUploadSuccess);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    onSuccessRef.current = onUploadSuccess;
  }, [onUploadSuccess]);

  const hasUploadedImage = Boolean(currentPublicId || currentPreviewUrl);
  const previewSrc = resolveFallbackPreviewUrl(
    currentPublicId,
    currentPreviewUrl
  );

  return (
    <div className="space-y-3">
      <CldUploadWidget
        uploadPreset={UPLOAD_PRESET}
        options={{
          maxFiles: 1,
          multiple: false,
          resourceType: "image",
          folder: "tasks",
          maxFileSize: 10485760,
          clientAllowedFormats: ["png", "jpg", "jpeg", "webp"],
          sources: ["local", "camera", "url"],
        }}
        onSuccess={(result) => {
          setUploadError(null);
          if (
            result.info &&
            typeof result.info === "object" &&
            "public_id" in result.info &&
            "secure_url" in result.info
          ) {
            onSuccessRef.current(
              String(result.info.public_id),
              String(result.info.secure_url)
            );
          }
        }}
        onError={(error) => {
          const message =
            typeof error === "string"
              ? error
              : error && typeof error === "object" && "statusText" in error
                ? String(error.statusText)
                : "Gagal mengunggah gambar ke Cloudinary. Pastikan format PNG/JPG/JPEG/WEBP dan ukuran maksimal 10 MB.";
          setUploadError(message);
        }}
      >
        {({ open, isLoading }) => {
          const handleOpenWidget = () => {
            setUploadError(null);
            if (typeof open === "function") {
              open();
            } else {
              setUploadError(
                "Widget Cloudinary belum siap. Periksa koneksi atau konfigurasi NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME."
              );
            }
          };

          return (
            <div className="space-y-3">
              {hasUploadedImage ? (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-background">
                      {previewSrc ? (
                        <Image
                          src={previewSrc}
                          alt="Preview lampiran tugas"
                          fill
                          sizes="56px"
                          className="object-cover"
                        />
                      ) : (
                        <ImageIcon
                          className="h-6 w-6 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Gambar terlampir</span>
                      </div>
                      {currentPublicId && (
                        <code className="block max-w-full truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {currentPublicId}
                        </code>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={Boolean(isLoading)}
                      onClick={handleOpenWidget}
                      className="gap-1.5"
                    >
                      <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ganti</span>
                    </Button>

                    {onRemove && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setUploadError(null);
                          onRemove();
                        }}
                        aria-label="Hapus gambar lampiran"
                        className="gap-1.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hapus</span>
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <ImageIcon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-foreground">
                      Unggah gambar lampiran tugas
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      PNG, JPG, JPEG, atau WEBP (maks. 10 MB)
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={Boolean(isLoading)}
                    onClick={handleOpenWidget}
                    className="gap-1.5"
                  >
                    <UploadCloud className="h-4 w-4" aria-hidden="true" />
                    <span>{isLoading ? "Memuat Widget…" : "Pilih Gambar"}</span>
                  </Button>
                </div>
              )}
            </div>
          );
        }}
      </CldUploadWidget>

      {uploadError && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {uploadError}
        </p>
      )}
    </div>
  );
}

