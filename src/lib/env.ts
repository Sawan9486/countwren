import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");
const secret = z.string().min(32, "must be at least 32 characters");

const schema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    BETTER_AUTH_SECRET: secret,
    IP_HASH_SALT: secret,
    CRON_SECRET: secret,
    DEMO_PASSWORD: z.string().min(8),
    OWNER_PASSWORD: z.string().min(12).optional(),
    NEXT_PUBLIC_APP_URL: z.url(),

    AI_MODE: z.enum(["fixture", "live"]).optional(),
    ANTHROPIC_API_KEY: z.string().min(1).optional(),
    ANTHROPIC_MODEL: z.string().default("claude-opus-5-6"),
    NEXT_PUBLIC_ALLOW_BYOK: flag,
    FIXTURE_DELAY_SCALE: z.coerce.number().min(0).max(5).default(0.5),
    DAILY_SPEND_CAP_USD: z.coerce.number().min(0).default(1),

    STORAGE_DRIVER: z.enum(["local", "database"]).default("local"),
    LOCAL_STORAGE_DIR: z.string().default(".local/uploads"),
    UPLOAD_TTL_HOURS: z.coerce.number().positive().default(24),
    DEMO_STORAGE_CAP_MB: z.coerce.number().positive().default(100),
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().optional(),

    PUBLIC_DEMO: flag,
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const need = (name: keyof typeof env, message: string) => {
      if (!env[name]) ctx.addIssue({ code: "custom", path: [name], message });
    };
    if (env.AI_MODE === "live" && !env.ANTHROPIC_API_KEY)
      ctx.addIssue({ code: "custom", message: "AI_MODE=live needs ANTHROPIC_API_KEY" });
    if (env.VERCEL_ENV === "production") {
      if (env.STORAGE_DRIVER === "local")
        ctx.addIssue({
          code: "custom",
          path: ["STORAGE_DRIVER"],
          message: "must be database in production: there is no disk to keep files on",
        });
      need("UPSTASH_REDIS_REST_URL", "is needed in production");
      need("UPSTASH_REDIS_REST_TOKEN", "is needed in production");
    }
  });

export type Env = z.infer<typeof schema>;

/** Throws one readable error that names every missing or wrong variable. Never prints values. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // An empty value in a .env file means "not set".
  const set = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const result = schema.safeParse(set);
  if (result.success) return result.data;
  const lines = result.error.issues.map((issue) => {
    const name = issue.path.join(".");
    if (!name) return issue.message;
    return set[name] === undefined && issue.code !== "custom"
      ? `${name} is missing`
      : `${name} ${issue.message}`;
  });
  throw new Error(`Environment is not set up:\n- ${lines.join("\n- ")}`);
}

let cached: Env | undefined;

export function getEnv(): Env {
  return (cached ??= parseEnv(process.env));
}
