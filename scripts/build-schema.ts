// Writes the JSON Schema that goes with every live request. Run after changing extraction-schema.ts.
import { writeFileSync } from "node:fs";
import { wireSchema } from "../src/lib/ai/wire-schema.ts";

writeFileSync("src/lib/ai/wire-schema.json", `${JSON.stringify(wireSchema(), null, 2)}\n`);
console.log("Wrote src/lib/ai/wire-schema.json");
