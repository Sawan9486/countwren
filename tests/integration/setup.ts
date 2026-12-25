import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";
import { TEST_ENV } from "./database";

const folder = mkdtempSync(join(tmpdir(), "countwren-test-"));
Object.assign(process.env, TEST_ENV, { LOCAL_STORAGE_DIR: folder });
afterAll(() => rmSync(folder, { recursive: true, force: true }));
