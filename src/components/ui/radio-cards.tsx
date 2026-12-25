"use client";

import { useId } from "react";

/** A few choices that each need a word of explanation. */
export function RadioCards<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: Value; title: string; note: string }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-label font-semibold text-ink-muted">{label}</legend>
      <div className="grid gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-input bg-surface px-3.5 py-2 inset-ring-[1.5px] inset-ring-border-input has-checked:bg-primary-wash has-checked:inset-ring-2 has-checked:inset-ring-primary has-focus-visible:outline-[2.5px] has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
          >
            <input
              type="radio"
              name={name}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-4.5 shrink-0 appearance-none rounded-full bg-surface inset-ring-[1.5px] inset-ring-border-input outline-none checked:inset-ring-[5px] checked:inset-ring-primary"
            />
            <span>
              <span className="block font-bold">{option.title}</span>
              <span className="block text-label text-ink-muted">{option.note}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
