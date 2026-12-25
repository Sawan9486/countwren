import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const base =
  "relative inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap select-none " +
  "transition-colors duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0";

const variants = {
  primary:
    "bg-primary text-on-primary enabled:hover:bg-primary-strong enabled:active:bg-primary-strong",
  quiet:
    "bg-primary-wash text-primary enabled:hover:bg-primary enabled:hover:text-on-primary enabled:active:bg-primary-strong",
  plain:
    "text-primary underline-offset-4 enabled:hover:underline enabled:active:text-primary-strong",
  dark: "bg-on-error text-surface focus-visible:outline-on-error enabled:hover:bg-ink enabled:active:bg-ink",
  white: "bg-surface text-primary focus-on-primary enabled:hover:bg-lime enabled:hover:text-ink",
  danger:
    "bg-error-wash text-error-text enabled:hover:bg-error-text enabled:hover:text-surface enabled:active:bg-error-text",
};

const sizes = {
  md: "min-h-11 px-5 text-base",
  lg: "min-h-12 px-6 text-md",
  sm: "min-h-9 px-4 text-label pointer-coarse:min-h-11",
};

export interface ButtonStyle {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

/** Also used on links that look like buttons. */
export function buttonClass({ variant = "primary", size = "md" }: ButtonStyle = {}): string {
  return cn(base, variants[variant], sizes[size]);
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ButtonStyle {
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant,
  size,
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(buttonClass({ variant, size }), className)}
      {...props}
    >
      <span className={cn("inline-flex items-center gap-2", loading && "opacity-0")}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 grid place-items-center">
          <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
        </span>
      )}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Names the button for everyone: screen readers and the tooltip. */
  label: string;
  children: ReactNode;
}

export function IconButton({
  label,
  className,
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid size-9 shrink-0 place-items-center rounded-full bg-surface text-ink transition-colors duration-150",
        "enabled:hover:bg-primary enabled:hover:text-on-primary enabled:active:bg-primary-strong",
        "disabled:cursor-not-allowed disabled:text-ink-muted disabled:opacity-45 pointer-coarse:size-11",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
