import checksums from "../../../scripts/samples/checksums.json" with { type: "json" };

export interface BundledSample {
  id: string;
  path: string;
  pages: number;
}

const bySha = new Map<string, BundledSample>(
  Object.entries(checksums)
    // The list also holds files made for the tests. Only S01 to S19 come with the app.
    .filter(([id]) => /^S\d\d$/.test(id))
    .map(([id, { path, pages, sha256 }]) => [sha256, { id, path, pages }]),
);
const byId = new Map([...bySha.values()].map((sample) => [sample.id, sample]));

export const sampleByHash = (sha256: string) => bySha.get(sha256);
export const sampleById = (id: string) => byId.get(id);
