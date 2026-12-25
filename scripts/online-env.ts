import { randomBytes } from "node:crypto";

export interface Answers {
  appUrl: string;
  databaseUrl: string;
  redisUrl: string;
  redisToken: string;
}

const secret = () => randomBytes(32).toString("hex");

/** The sentence that says what is wrong with an answer, without repeating the answer. */
export function problemWith(key: keyof Answers, value: string): string | null {
  const url = URL.parse(value);
  switch (key) {
    case "appUrl":
      return url?.protocol === "https:" && url.pathname === "/" && !value.endsWith("/")
        ? null
        : "This should look like https://countwren.vercel.app, with nothing after it.";
    case "databaseUrl":
      return url && /^postgres(ql)?:$/.test(url.protocol) && url.password
        ? null
        : "This should start with postgresql:// and hold a password. Use Neon's copy button.";
    case "redisUrl":
      return url?.protocol === "https:" ? null : "This should start with https://.";
    case "redisToken":
      return value.length >= 20 ? null : "This looks too short. Use Upstash's copy button.";
  }
}

/** Neon's shared address is for the app. Making tables wants the direct one. */
export const directUrl = (url: string) => url.replace("-pooler.", ".");

/** Everything the online app needs. Secrets made on an earlier run stay as they were. */
export function onlineEnv(answers: Answers, before: Record<string, string | undefined> = {}) {
  return {
    NEXT_PUBLIC_APP_URL: answers.appUrl,
    DATABASE_URL: answers.databaseUrl,
    UPSTASH_REDIS_REST_URL: answers.redisUrl,
    UPSTASH_REDIS_REST_TOKEN: answers.redisToken,
    BETTER_AUTH_SECRET: before.BETTER_AUTH_SECRET || secret(),
    IP_HASH_SALT: before.IP_HASH_SALT || secret(),
    CRON_SECRET: before.CRON_SECRET || secret(),
    // Shown on the sign-in page, so it is no secret.
    DEMO_PASSWORD: "open-the-demo",
    AI_MODE: "fixture",
    NEXT_PUBLIC_ALLOW_BYOK: "true",
    PUBLIC_DEMO: "true",
    STORAGE_DRIVER: "database",
    // Makes Vercel use the package manager version this project names.
    ENABLE_EXPERIMENTAL_COREPACK: "1",
  };
}
