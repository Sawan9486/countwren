// pnpm db:seed         people, sign-ins and the demo workspace
// pnpm db:reset-demo   the demo workspace only
import { hashPassword } from "../src/lib/auth/password.ts";
import { getDb } from "../src/lib/db/index.ts";
import { resetDemo, seedPeople, type Account } from "../src/lib/demo/seed.ts";
import { getEnv } from "../src/lib/env.ts";
import { purgeUploads } from "../src/lib/files/purge.ts";
import { getStorage } from "../src/lib/files/storage.ts";
import { demoSamples } from "./demo-samples.ts";

const env = getEnv();
const db = getDb();

if (!process.argv.includes("--reset-only")) {
  const signIns: Account[] = [
    { person: "demo", passwordHash: await hashPassword(env.DEMO_PASSWORD) },
  ];
  if (env.OWNER_PASSWORD)
    signIns.push({ person: "ruth", passwordHash: await hashPassword(env.OWNER_PASSWORD) });
  await seedPeople(db, signIns);
}
// The files first: the reset removes the rows that say where they are.
await purgeUploads(db, getStorage(), "all");
await resetDemo(db, { samples: demoSamples() });
await db.$client.end();
console.log("The demo workspace is in its first state: 19 documents and 2 exports.");
