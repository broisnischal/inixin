import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2Icon, RefreshCcwIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import AIFileUpload, { type UploadedFile } from "@/components/ui/ai-file-upload";
import { Button } from "@/components/ui/button";
import { useUploadThing } from "@/lib/uploadthing";
import type { UploadedImage } from "@/lib/uploadthing-functions";
import { uploadedImagesQueryKey, uploadedImagesQueryOptions } from "@/lib/uploadthing-queries";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const queryClient = useQueryClient();
  const [localFiles, setLocalFiles] = useState<UploadedFile[]>([]);
  const { data: uploadedImages = [], isFetching, refetch } = useQuery(uploadedImagesQueryOptions());

  const { startUpload } = useUploadThing("imageUploader", {
    onUploadProgress: (progress) => {
      setLocalFiles((prev) =>
        prev.map((item) =>
          item.status === "uploading"
            ? {
                ...item,
                progress,
              }
            : item,
        ),
      );
    },
    onUploadError: (error) => {
      setLocalFiles((prev) =>
        prev.map((item) =>
          item.status === "uploading"
            ? {
                ...item,
                status: "error",
                error: error.message,
              }
            : item,
        ),
      );
      toast.error(error.message);
    },
  });

  const handleFilesSelected = async (files: File[]) => {
    const itemsToAdd = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      status: "uploading" as const,
      progress: 0,
    }));
    const pendingIds = new Set<string>(itemsToAdd.map((item) => item.id));

    setLocalFiles((prev) => [...prev, ...itemsToAdd]);

    try {
      const uploaded = await startUpload(files);

      setLocalFiles((prev) =>
        prev.map((item) =>
          pendingIds.has(item.id)
            ? {
                ...item,
                status: "completed",
                progress: 100,
              }
            : item,
        ),
      );

      if (uploaded && uploaded.length > 0) {
        queryClient.setQueryData<UploadedImage[]>(uploadedImagesQueryKey, (prev = []) => {
          const existingKeys = new Set(prev.map((image) => image.key));
          const optimistic = uploaded
            .filter((file) => !existingKeys.has(file.key))
            .map((file) => ({
              id: file.key,
              key: file.key,
              name: file.name,
              url: file.ufsUrl,
            }));
          return [...optimistic, ...prev];
        });
      }

      toast.success("Upload complete");
      void queryClient.invalidateQueries({
        queryKey: uploadedImagesQueryKey,
      });
    } catch {
      setLocalFiles((prev) =>
        prev.map((item) =>
          pendingIds.has(item.id) && item.status === "uploading"
            ? {
                ...item,
                status: "error",
                error: "Upload failed",
              }
            : item,
        ),
      );
    }
  };

  const handleFileRemove = (fileId: string) => {
    setLocalFiles((prev) => {
      const fileToRemove = prev.find((item) => item.id === fileId);
      if (fileToRemove?.preview) {
        URL.revokeObjectURL(fileToRemove.preview);
      }
      return prev.filter((item) => item.id !== fileId);
    });
  };

  const hasUploadingLocalFiles = localFiles.some((file) => file.status === "uploading");

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-6xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Upload images</h1>
          <p className="text-sm text-muted-foreground">
            Shadcn-style uploader with server-synced image gallery.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            refetch();
          }}
          disabled={isFetching}
        >
          {isFetching ? (
            <Loader2Icon className="mr-2 size-4 animate-spin" />
          ) : (
            <RefreshCcwIcon className="mr-2 size-4" />
          )}
          Refresh images
        </Button>
      </div>

      <AIFileUpload
        acceptedTypes={["image/*"]}
        maxFiles={5}
        maxSize={4 * 1024 * 1024}
        onFileRemove={handleFileRemove}
        onFilesSelected={handleFilesSelected}
        uploadedFiles={localFiles}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium">Uploaded images ({uploadedImages.length})</h2>
          {isFetching || hasUploadingLocalFiles ? (
            <Loader2Icon className="size-4 animate-spin text-muted-foreground" />
          ) : null}
        </div>
        {uploadedImages.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            No uploaded images found yet.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {uploadedImages.map((image) => (
              <figure key={image.id} className="overflow-hidden rounded-lg border bg-card">
                <img src={image.url} alt={image.name} className="h-40 w-full object-cover" />
                <figcaption className="truncate border-t p-2 text-xs text-muted-foreground">
                  {image.name}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
