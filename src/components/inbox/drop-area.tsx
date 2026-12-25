"use client";

import { useId, useState, type DragEvent, type Ref } from "react";
import { cn } from "@/lib/cn";

/** A phone has nothing to drop from, so it gets other words. */
const ADD_FILES = (
  <>
    <span className="pointer-coarse:hidden">Drop invoices here</span>
    <span className="hidden pointer-coarse:inline">Choose files</span>
  </>
);
const FILE_KINDS = (
  <>
    <span className="pointer-coarse:hidden">or choose files: </span>
    PDF or photo, up to 20, 4 MB each
  </>
);

export function DropArea({
  ref,
  onFiles,
  uploading,
  camera,
  initialOver = false,
}: {
  ref?: Ref<HTMLInputElement>;
  onFiles?: (files: File[]) => void;
  uploading?: number;
  /** Opens the camera of a phone. */
  camera?: boolean;
  /** Shows the drag-over state, for the styleguide. */
  initialOver?: boolean;
}) {
  const [over, setOver] = useState(initialOver);
  const id = useId();

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    onFiles?.([...event.dataTransfer.files]);
  }

  return (
    <label
      htmlFor={id}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cn(
        "grid h-full cursor-pointer content-center rounded-card border-2 border-dashed border-primary px-4 py-6 text-center max-xl:md:py-2 transition-colors duration-150",
        "hover:bg-primary-wash has-focus-visible:outline-[2.5px] has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
        over && "bg-primary-wash",
      )}
    >
      <input
        id={id}
        ref={ref}
        type="file"
        multiple
        accept={camera ? "image/jpeg" : ".pdf,.jpg,.jpeg,.png,.webp"}
        capture={camera ? "environment" : undefined}
        disabled={uploading !== undefined}
        onChange={(event) => {
          onFiles?.([...(event.target.files ?? [])]);
          event.target.value = ""; // so that the same file can be chosen again
        }}
        className="sr-only"
      />
      <span className="block text-md font-bold text-primary">
        {uploading !== undefined
          ? `Adding ${uploading} ${uploading === 1 ? "file" : "files"}…`
          : over
            ? "Let go to add them"
            : camera
              ? "Take a photo"
              : ADD_FILES}
      </span>
      <span className="mt-0.5 block text-label text-balance text-ink-muted">
        {camera ? "of a receipt or an invoice" : FILE_KINDS}
      </span>
    </label>
  );
}
