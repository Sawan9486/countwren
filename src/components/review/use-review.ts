"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewDocument } from "@/lib/review/document";
import type { ShownFlag } from "@/lib/review/problems";
import { afterEdits, changesBetween, type Edit, type Values } from "@/lib/review/values";
import { runAll, type CheckedDocument } from "@/lib/validation";
import { normaliseInvoiceNumber, normaliseSupplier } from "@/lib/validation/normalise";

const SAVE_AFTER_MS = 800;
const CHECK_AFTER_MS = 300;

export type SaveState = "idle" | "waiting" | "saving" | "saved" | "failed";

const sameKeys = (values: Values) =>
  `${normaliseSupplier(values.supplier.name ?? "")} ${normaliseInvoiceNumber(values.invoice_number ?? "")}`;

/**
 * The document while a person works on it. The checks run here at once, with the same code as on
 * the server; changes are saved a moment later, and the server's checks have the last word.
 */
export function useReview(initial: ReviewDocument, onSaved: () => void) {
  const [values, setValues] = useState<Values>(initial.values);
  const [preview, setPreview] = useState<Edit | null>(null);
  const [edited, setEdited] = useState<readonly string[]>(initial.edited);
  const [known, setKnown] = useState({ values: initial.values, flags: initial.flags });
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [problem, setProblem] = useState<string | null>(null);

  const latest = useRef(initial.values);
  const unsaved = useRef<Edit>({});
  const saving = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saved = useRef(onSaved);
  useEffect(() => {
    saved.current = onSaved;
  });

  const hasUnsaved = () => Object.keys(unsaved.current).length > 0;
  const url = `/api/documents/${initial.id}`;

  /** Saves everything that isn't saved yet. False when that didn't work. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current);
    saving.current ??= (async () => {
      try {
        while (Object.keys(unsaved.current).length > 0) {
          const edit = unsaved.current;
          const sent = latest.current;
          unsaved.current = {};
          setSaveState("saving");
          const answer = await send(url, edit);
          if (!answer.ok) {
            unsaved.current = { ...edit, ...unsaved.current };
            setProblem(answer.message);
            setSaveState("failed");
            return false;
          }
          setKnown({ values: sent, flags: answer.flags });
        }
        setProblem(null);
        setSaveState((now) => (now === "saving" ? "saved" : now));
        return true;
      } finally {
        saving.current = null;
      }
    })();
    return saving.current.then((ok) => {
      if (ok) saved.current();
      return ok;
    });
  }, [url]);

  /** Takes in a finished change. `latest` is up to date at once, the screen follows. */
  const change = useCallback(
    (edit: Edit) => {
      const before = latest.current;
      const after = { ...before, ...edit };
      const fields = changesBetween(before, after).map((one) => one.field);
      setPreview(null);
      if (fields.length === 0) return;
      latest.current = after;
      unsaved.current = { ...unsaved.current, ...edit };
      setValues(after);
      setEdited((now) => [...new Set([...now, ...fields])]);
      setSaveState("waiting");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [flush],
  );

  // Leaving the page or the document doesn't lose the last change.
  useEffect(() => {
    const leave = () => {
      clearTimeout(timer.current);
      if (!hasUnsaved()) return;
      const body = JSON.stringify(unsaved.current);
      unsaved.current = {};
      void fetch(url, { method: "PATCH", body, keepalive: body.length < 60_000 })
        .then(() => saved.current())
        .catch(() => {});
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [url]);

  const settled = usePreviewed(values, preview);
  const flags = useMemo(() => {
    if (settled === known.values) return known.flags;
    const doc = asChecked(initial, settled, edited);
    const found = runAll(doc, { today: initial.today, findDuplicate: () => null }).map(
      (flag): ShownFlag => ({ ...flag, related: null }),
    );
    // Only the server can look for copies. What it said holds until the name or number changes.
    const copy = known.flags.find((flag) => flag.code === "DUPLICATE_NUMBER");
    return copy && sameKeys(settled) === sameKeys(known.values) ? [copy, ...found] : found;
  }, [settled, known, initial, edited]);

  return {
    values,
    /** With what is being typed right now. */
    shown: settled,
    checked: useMemo(() => asChecked(initial, settled, edited), [initial, settled, edited]),
    flags,
    edited,
    change,
    preview: setPreview,
    flush,
    saveState,
    problem,
  };
}

/** The values with the unfinished typing in them, a moment after the last key. */
function usePreviewed(values: Values, preview: Edit | null): Values {
  const [late, setLate] = useState<Edit | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setLate(preview), preview ? CHECK_AFTER_MS : 0);
    return () => clearTimeout(timer);
  }, [preview]);
  return useMemo(
    () => (preview && late ? { ...values, ...late } : values),
    [values, preview, late],
  );
}

const asChecked = (
  initial: ReviewDocument,
  values: Values,
  edited: readonly string[],
): CheckedDocument => ({
  ...values,
  date_as_printed: initial.datePrinted,
  ...afterEdits(initial, edited),
  extraction_invalid: initial.invalid,
});

type Saved = { ok: true; flags: ShownFlag[] } | { ok: false; message: string };

async function send(url: string, edit: Edit): Promise<Saved> {
  try {
    const response = await fetch(url, { method: "PATCH", body: JSON.stringify(edit) });
    const body = (await response.json()) as {
      flags?: ShownFlag[];
      error?: { message: string };
    };
    if (response.ok && body.flags) return { ok: true, flags: body.flags };
    return { ok: false, message: body.error?.message ?? "Your change couldn't be saved." };
  } catch {
    return { ok: false, message: "Your change isn't saved: the connection was lost." };
  }
}
