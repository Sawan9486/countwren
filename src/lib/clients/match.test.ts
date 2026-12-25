import { describe, expect, it } from "vitest";
import { CLIENTS, STEPS } from "../demo/plan";
import { loadSamples } from "../../../scripts/samples/sample";
import { matchClient } from "./match";

const clients = Object.entries(CLIENTS).map(([id, client]) => ({ id, ...client }));
const match = (name: string | null, tax_id: string | null = null) =>
  matchClient(clients, { name, tax_id });
const { pottery, florist, interiors } = CLIENTS;

describe("matchClient", () => {
  it("finds a client by tax number, however it is written", () => {
    expect(match("Somebody else", interiors.tax_id)).toBe("interiors");
    expect(match(null, pottery.tax_id.replace("GB ", ""))).toBe("pottery");
    expect(match(null, pottery.tax_id.replaceAll(" ", ""))).toBe("pottery");
  });

  it("trusts the number over the name", () => {
    expect(match(florist.name, interiors.tax_id)).toBe("interiors");
  });

  it("finds a client by name or short name, without minding case, dots or Ltd", () => {
    expect(match(`${pottery.name.toUpperCase()} LTD.`)).toBe("pottery");
    expect(match(florist.name.replace("&", "and"))).toBe("florist");
    for (const alias of interiors.aliases) expect(match(alias)).toBe("interiors");
    // A number that nobody has doesn't stop the name from fitting.
    expect(match(pottery.name, "GB 111 1111 11")).toBe("pottery");
  });

  it("leaves it to a person when nobody fits, or two do", () => {
    expect(match(null)).toBeNull();
    expect(match("Ltd")).toBeNull();
    expect(match(`${pottery.name} North`)).toBeNull();
    const twins = [...clients, { ...clients[0]!, id: "twin" }];
    expect(matchClient(twins, { name: pottery.name, tax_id: null })).toBeNull();
  });

  it("gives every sample that names a buyer to its own client", () => {
    for (const { id, extraction } of loadSamples())
      expect(matchClient(clients, extraction.buyer), id).toBe(
        extraction.buyer.name || extraction.buyer.tax_id ? STEPS[id]!.client : null,
      );
  });
});
