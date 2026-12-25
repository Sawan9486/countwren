"use client";

import { IconEye, IconEyeOff, IconInfoCircle } from "@tabler/icons-react";
import { useId, useState } from "react";
import { Button, IconButton } from "./button";
import { FieldShell, inputClass } from "./field";

const WHERE = [
  ["Key", "This tab and api.anthropic.com only"],
  [
    "Document",
    "Anthropic, which keeps it for 30 days, and Countwren storage for 24 hours. Other visitors can't\u00a0see\u00a0it",
  ],
  ["Results", "Countwren"],
];

/** The body of the "Use your own key" dialog. It never keeps or reports the key itself. */
export function KeyForm({
  inUse = false,
  invalid = false,
  defaultValue = "",
  onUse,
  onForget,
}: {
  inUse?: boolean;
  invalid?: boolean;
  defaultValue?: string;
  onUse?: (key: string) => void;
  onForget?: () => void;
}) {
  const noticeId = useId();
  const [shown, setShown] = useState(false);
  const [empty, setEmpty] = useState(defaultValue === "");
  const error = invalid ? "Anthropic didn't accept that key. Check it and try again." : undefined;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const box = event.currentTarget.elements.namedItem("key") as HTMLInputElement;
        const key = box.value.trim();
        box.value = ""; // nothing on the page holds it any longer
        setEmpty(true);
        if (key) onUse?.(key);
      }}
    >
      <div className="flex gap-3 rounded-card bg-primary-wash p-4">
        <IconInfoCircle
          size={20}
          stroke={1.75}
          className="shrink-0 text-primary"
          aria-hidden="true"
        />
        <div id={noticeId}>
          <p className="font-bold">Before you paste a key</p>
          <p className="mt-1">
            Your key stays in this tab&apos;s memory. Your browser sends the document straight to
            Anthropic with it; Countwren&apos;s server never receives the key. Reloading or closing
            the tab forgets it. Reads are billed to your Anthropic account, so use a key you can
            revoke, with a low spend limit. Uploaded files are deleted after 24&nbsp;hours.
          </p>
        </div>
      </div>
      <div className="mt-5" role={invalid ? "alert" : undefined}>
        <FieldShell label="Anthropic API key" error={error}>
          {({ id, describedBy }) => (
            <div className="flex items-center gap-2">
              {inUse ? (
                <input
                  key="held"
                  id={id}
                  readOnly
                  value="Key held in this tab only."
                  className={inputClass({})}
                />
              ) : (
                <>
                  <input
                    // A box of its own, so that the one the key was typed in is gone afterwards.
                    key="typed"
                    id={id}
                    name="key"
                    type={shown ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    defaultValue={defaultValue}
                    onChange={(event) => setEmpty(event.target.value === "")}
                    aria-invalid={invalid || undefined}
                    aria-describedby={[noticeId, describedBy].filter(Boolean).join(" ")}
                    className={inputClass({ error }, true)}
                  />
                  <IconButton
                    label={shown ? "Hide the key" : "Show the key"}
                    aria-pressed={shown}
                    onClick={() => setShown(!shown)}
                    className="bg-primary-wash text-primary"
                  >
                    {shown ? (
                      <IconEyeOff size={18} stroke={1.75} />
                    ) : (
                      <IconEye size={18} stroke={1.75} />
                    )}
                  </IconButton>
                </>
              )}
            </div>
          )}
        </FieldShell>
      </div>
      <h3 className="mt-5 text-base">What goes where</h3>
      <dl className="mt-1 divide-y divide-divider">
        {WHERE.map(([what, where]) => (
          <div key={what} className="grid grid-cols-[5.5rem_1fr] gap-3 py-2">
            <dt className="font-semibold text-ink-muted">{what}</dt>
            <dd className="font-medium">{where}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-3">
        {inUse ? (
          <Button variant="quiet" onClick={onForget}>
            Forget key
          </Button>
        ) : (
          <Button type="submit" disabled={empty}>
            Use this key in this tab
          </Button>
        )}
      </div>
    </form>
  );
}
