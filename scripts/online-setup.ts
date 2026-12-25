// pnpm online:setup : gets the free online database ready and writes .local/vercel.env, the
// settings to import into Vercel. Keys are typed or pasted into hidden prompts: they are never
// shown, and never part of a command.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv as parseFile } from "node:util";
import { Redis } from "@upstash/redis";
import { parseEnv } from "../src/lib/env.ts";
import { directUrl, onlineEnv, problemWith, type Answers } from "./online-env.ts";

const FILE = ".local/vercel.env";

class Cancelled extends Error {}

/** Reads one line. Hidden ones show nothing, not even how long they are. */
function ask(label: string, hidden: boolean): Promise<string> {
  const { stdin, stdout } = process;
  stdout.write(label);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = () => {
      stdin.off("data", read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    function read(chunk: string) {
      for (const letter of chunk) {
        if (letter === "\r" || letter === "\n") {
          finish();
          return resolve(value.trim());
        }
        if (letter === "\u0003" || letter === "\u0004") {
          finish();
          return reject(new Cancelled());
        }
        if (letter === "\u007f" || letter === "\b") {
          if (value && !hidden) stdout.write("\b \b");
          value = value.slice(0, -1);
        } else if (letter >= " ") {
          value += letter;
          if (!hidden) stdout.write(letter);
        }
      }
    }
    stdin.on("data", read);
  });
}

async function answer(key: keyof Answers, label: string, hidden = true, usual = "") {
  for (;;) {
    const value = (await ask(label, hidden)) || usual;
    const problem = problemWith(key, value);
    if (!problem) return value;
    console.log(problem);
  }
}

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("Run this yourself in a terminal, so that the keys stay hidden.");
  process.exit(2);
}

try {
  console.log("Nothing you paste is shown. Press Enter after each answer.\n");
  const answers: Answers = {
    appUrl: await answer(
      "appUrl",
      "1 of 4. Address of the app (Enter for https://countwren.vercel.app): ",
      false,
      "https://countwren.vercel.app",
    ),
    databaseUrl: await answer("databaseUrl", "2 of 4. Neon connection string (hidden): "),
    redisUrl: await answer("redisUrl", "3 of 4. Upstash REST URL (hidden): "),
    redisToken: await answer("redisToken", "4 of 4. Upstash REST token (hidden): "),
  };
  const before = existsSync(FILE) ? parseFile(readFileSync(FILE, "utf8")) : {};
  const settings = onlineEnv(answers, before);
  parseEnv({ ...settings, VERCEL_ENV: "production" });

  console.log("\nTrying the counters at Upstash…");
  await new Redis({ url: answers.redisUrl, token: answers.redisToken }).ping();

  // The child programs get the settings from memory. Nothing secret is on a command line.
  const env = { ...process.env, ...settings, DATABASE_URL: directUrl(answers.databaseUrl) };
  for (const [what, script] of [
    ["Making the tables at Neon…", "scripts/migrate.ts"],
    ["Filling in the demo…", "scripts/seed.ts"],
  ] as const) {
    console.log(what);
    const { status } = spawnSync(process.execPath, [script], { env, stdio: "inherit" });
    if (status !== 0) throw new Error(`${script} did not finish`);
  }

  mkdirSync(".local", { recursive: true, mode: 0o700 });
  const lines = Object.entries(settings).map(([name, value]) => `${name}=${value}`);
  writeFileSync(FILE, `${lines.join("\n")}\n`, { mode: 0o600 });
  console.log(`\nDone. The settings for Vercel are in ${FILE}. Delete that file after the import.`);
} catch (error) {
  if (error instanceof Cancelled) console.error("Stopped. Run it again when you're ready.");
  else {
    // The message of a failed connection can hold the address, so only its kind is shown.
    console.error(
      `\nThat didn't work (${error instanceof Error ? error.name : "unknown"}). Check the four answers and run it again.`,
    );
  }
  process.exit(1);
}
