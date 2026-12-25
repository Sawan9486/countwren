"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";

export type Shortcut = "a" | "r" | "j" | "k" | "e" | "?";

const LIST: [Shortcut, string][] = [
  ["a", "Approve"],
  ["r", "Reject"],
  ["j", "Next document"],
  ["k", "Previous document"],
  ["e", "Go to the first problem"],
  ["?", "Show this list"],
];

const NAME = "countwren-shortcuts";
const listeners = new Set<() => void>();
const setting = {
  isOn: () => localStorage.getItem(NAME) !== "off",
  set(on: boolean) {
    if (on) localStorage.removeItem(NAME);
    else localStorage.setItem(NAME, "off");
    listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

/** Single keys, never while somebody types, holds another key, or has a dialog open. */
export function useShortcuts(actions: Partial<Record<Shortcut, () => void>>) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    function press(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement;
      if (
        target.closest("input, textarea, select, [contenteditable], [role=dialog], [role=listbox]")
      )
        return;
      if (document.querySelector("[role=dialog]") || !setting.isOn()) return;
      const action = latest.current[event.key.toLowerCase() as Shortcut];
      if (!action) return;
      event.preventDefault();
      action();
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const on = useSyncExternalStore(setting.subscribe, setting.isOn, () => true);
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Keyboard shortcuts"
      description="They rest while you type in a field."
    >
      <dl className="divide-y divide-divider">
        {LIST.map(([key, label]) => (
          <div key={key} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="font-medium">{label}</dt>
            <dd>
              <Kbd>{key.toUpperCase()}</Kbd>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <Checkbox
          label="Use single-key shortcuts"
          checked={on}
          onChange={(event) => setting.set(event.target.checked)}
        />
      </div>
    </Dialog>
  );
}
