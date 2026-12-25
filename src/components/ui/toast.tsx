"use client";

import { IconAlertCircle, IconCircleCheck, IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./button";

export interface ToastProps {
  tone: "success" | "error";
  children: ReactNode;
  onClose: () => void;
  /** Milliseconds on screen. Hovering or focusing pauses it. */
  duration?: number;
}

export function Toast({ tone, children, onClose, duration = 4000 }: ToastProps) {
  const [paused, setPaused] = useState(false);
  const left = useRef(duration);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (paused) return;
    const started = Date.now();
    const timer = setTimeout(() => close.current(), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - started;
    };
  }, [paused]);

  const Icon = tone === "error" ? IconAlertCircle : IconCircleCheck;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="flex w-full max-w-sm animate-[rise_150ms_ease-out] items-center gap-3 rounded-card bg-surface py-3 pr-2 pl-4 shadow-doc"
    >
      <Icon
        size={22}
        stroke={2}
        aria-hidden="true"
        className={cn("shrink-0", tone === "error" ? "text-error-text" : "text-success-text")}
      />
      <p className="flex-1 font-semibold">{children}</p>
      <IconButton label="Dismiss" onClick={onClose}>
        <IconX size={16} stroke={2} />
      </IconButton>
    </div>
  );
}

/** Where toasts sit: bottom right, above everything. */
export function ToastRegion({ children }: { children: ReactNode }) {
  return (
    // Above the action bar: "Approve" must stay free for the next document.
    <div className="fixed right-4 bottom-34 left-4 z-50 flex flex-col items-end gap-3 sm:left-auto sm:w-90 md:bottom-24">
      {children}
    </div>
  );
}
