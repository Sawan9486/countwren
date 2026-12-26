"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { freshenDemo } from "@/lib/demo/use";
import { getEnv } from "@/lib/env";
import { visitorKey } from "@/lib/limits/ip";
import { allowDemoSignIn, allowSignIn } from "@/lib/limits/rules";

export interface LoginState {
  error?: string;
  email?: string;
}

const Credentials = z.object({ email: z.email(), password: z.string().min(1).max(200) });

async function signIn(
  email: string,
  password: string,
  allowed: (visitor: string) => Promise<boolean>,
): Promise<LoginState> {
  const sent = await headers();
  if (!(await allowed(visitorKey(sent))))
    return { email, error: "Too many tries. Wait 15 minutes, then try again." };
  try {
    const { user } = await getAuth().api.signInEmail({
      body: { email, password },
      headers: sent,
    });
    await freshenDemo(user);
  } catch (error) {
    if (error instanceof APIError && error.statusCode < 500)
      return { email, error: "That email and password don't match. Check both and try again." };
    console.error("sign-in failed", error instanceof Error ? error.name : "unknown");
    return { email, error: "Sign-in isn't working right now. Try again in a minute." };
  }
  redirect("/app");
}

export async function signInWithPassword(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const parsed = Credentials.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { email, error: "Enter your email address and your password." };
  return signIn(parsed.data.email, parsed.data.password, allowSignIn);
}

export async function openDemo(): Promise<LoginState> {
  return signIn("demo@example.com", getEnv().DEMO_PASSWORD, allowDemoSignIn);
}

export async function signOut(): Promise<void> {
  await getAuth().api.signOut({ headers: await headers() });
  redirect("/login");
}
