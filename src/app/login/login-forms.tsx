"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { openDemo, signInWithPassword, type LoginState } from "./actions";

export function OpenDemoButton() {
  const [state, action, pending] = useActionState<LoginState>(openDemo, {});
  return (
    <form action={action}>
      <Button type="submit" variant="white" size="lg" loading={pending}>
        Open the demo workspace
      </Button>
      {state.error && (
        <p role="alert" className="mt-3 max-w-sm font-semibold">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(signInWithPassword, {} as LoginState);
  return (
    <form action={action} className="space-y-4">
      {state.error && (
        <p
          role="alert"
          className="rounded-card bg-error-wash px-4 py-3 font-semibold text-error-text"
        >
          {state.error}
        </p>
      )}
      <TextField
        key={state.email}
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        required
        defaultValue={state.email}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Sign in
      </Button>
    </form>
  );
}
