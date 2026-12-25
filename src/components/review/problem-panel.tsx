"use client";

import { Flag } from "@/components/ui/flag";
import type { Action, ShownFlag } from "@/lib/review/problems";
import { describe } from "@/lib/review/problems";
import type { CheckedDocument } from "@/lib/validation";
import { Figure, ProblemBanner } from "./problem-banner";

/** The first problem, in one sentence with one button. */
export function FirstProblem({
  flag,
  others,
  doc,
  readOnly,
  onAction,
}: {
  flag: ShownFlag;
  others: number;
  doc: CheckedDocument;
  readOnly?: boolean;
  onAction: (action: Action) => void;
}) {
  const { title, text, action } = describe(flag, doc);
  const words = title.split(" ");
  const usable = action && (!readOnly || action.do === "open");
  return (
    <ProblemBanner
      severity={flag.severity}
      // The last two words stay together, so no line holds a single one.
      title={`${words.slice(0, -1).join(" ")} ${words.at(-1)}`}
      others={others}
      fixLabel={usable ? action.label : undefined}
      onFix={() => action && onAction(action)}
    >
      {text.map((part, i) =>
        typeof part === "string" ? part : <Figure key={i}>{part.figure}</Figure>,
      )}
    </ProblemBanner>
  );
}

/** The rest of the problems, each with a way to its field. */
export function OtherProblems({
  flags,
  onGo,
}: {
  flags: readonly ShownFlag[];
  onGo: (field: string) => void;
}) {
  if (flags.length === 0) return null;
  return (
    <ul className="mb-3 space-y-2.5">
      {flags.map((flag, i) => (
        <li key={`${flag.code}-${i}`}>
          <Flag
            severity={flag.severity}
            code={flag.code}
            onGoToField={flag.fields[0] ? () => onGo(flag.fields[0]!) : undefined}
          >
            {flag.message}
          </Flag>
        </li>
      ))}
    </ul>
  );
}
