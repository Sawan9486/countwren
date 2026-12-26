import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { noteUse } from "../demo/use";
import { purgeDue } from "../files/purge";
import { getDb } from "../db";
import { accounts, sessions, users, verifications } from "../db/schema";
import { getEnv } from "../env";
import type { Person } from "../people";
import { hashPassword, verifyPassword } from "./password";

const stamps = { createdAt: "created_at", updatedAt: "updated_at" };

/**
 * Used only from server code. The library's own web address (/api/auth) is left out on purpose:
 * it would accept password guesses without the limit in the sign-in form, and nothing needs it.
 */
function createAuth() {
  const env = getEnv();
  return betterAuth({
    appName: "Countwren",
    baseURL: env.NEXT_PUBLIC_APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    telemetry: { enabled: false },
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
      },
    }),
    // Accounts are made by the seed. Nobody can sign up.
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    user: {
      fields: { emailVerified: "email_verified", ...stamps },
      additionalFields: {
        workspace_id: { type: "string", required: true, input: false },
        role: { type: "string", required: true, input: false },
      },
    },
    session: {
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        ...stamps,
      },
    },
    account: {
      fields: {
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        ...stamps,
      },
    },
    verification: { fields: { expiresAt: "expires_at", ...stamps } },
    advanced: {
      database: { generateId: "uuid" },
      // Visitor addresses are never stored, only a daily hash used for limits.
      ipAddress: { disableIpTracking: true },
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (instance ??= createAuth());
}

type Session = NonNullable<Awaited<ReturnType<ReturnType<typeof createAuth>["api"]["getSession"]>>>;

/** Everybody who opens the demo signs in to the same account, so there each visit counts alone. */
export const personOf = ({ user, session }: Session): Person => ({
  id: user.id,
  workspace_id: user.workspace_id,
  visit: user.role === "demo" ? session.id : null,
});

export const getSession = cache(async () => {
  // Asking for the request first tells the build that these pages can't be made ahead of time,
  // so building needs no settings and no database.
  const request = await headers();
  return getAuth().api.getSession({ headers: request });
});

/** A layout and its page both ask who is there. Once for both is enough. */
const beforePage = cache(async ({ user }: Session) => {
  await noteUse(user);
  await purgeDue();
});

/** For every page and route under /app: the signed-in person, or the sign-in page. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  await beforePage(session);
  return personOf(session);
}
