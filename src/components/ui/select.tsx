"use client";

import * as RadixSelect from "@radix-ui/react-select";
import { IconCheck, IconChevronDown } from "@tabler/icons-react";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { FieldShell, inputClass, type FieldState } from "./field";

export interface SelectProps extends FieldState {
  value?: string;
  options: { value: string; label: string }[];
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "data-field"?: string;
}

export function Select({
  value,
  options,
  onChange,
  placeholder = "Choose",
  disabled,
  className,
  "data-field": field,
  ...state
}: SelectProps) {
  const labelId = useId();
  return (
    <FieldShell {...state} className={className} labelId={labelId}>
      {({ id, describedBy }) => (
        <RadixSelect.Root value={value} onValueChange={onChange} disabled={disabled}>
          <RadixSelect.Trigger
            id={id}
            data-field={field}
            aria-labelledby={`${labelId} ${id}`}
            aria-describedby={describedBy}
            aria-invalid={state.error ? true : undefined}
            className={cn(
              inputClass(state),
              "disabled:inset-ring-transparent flex items-center justify-between gap-2 text-left",
            )}
          >
            <span className="truncate">
              <RadixSelect.Value placeholder={placeholder} />
            </span>
            <IconChevronDown
              size={16}
              stroke={2}
              className={cn("shrink-0 text-primary", disabled && "hidden")}
            />
          </RadixSelect.Trigger>
          <RadixSelect.Portal>
            <RadixSelect.Content
              position="popper"
              sideOffset={6}
              className="z-50 max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-card bg-surface p-1.5 shadow-doc"
            >
              <RadixSelect.Viewport>
                {options.map((option) => (
                  <RadixSelect.Item
                    key={option.value}
                    value={option.value}
                    className="flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-input px-3 text-base font-semibold outline-none data-highlighted:bg-primary-wash data-highlighted:text-primary pointer-coarse:min-h-11"
                  >
                    <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                    <RadixSelect.ItemIndicator>
                      <IconCheck size={16} stroke={2.2} />
                    </RadixSelect.ItemIndicator>
                  </RadixSelect.Item>
                ))}
              </RadixSelect.Viewport>
            </RadixSelect.Content>
          </RadixSelect.Portal>
        </RadixSelect.Root>
      )}
    </FieldShell>
  );
}
