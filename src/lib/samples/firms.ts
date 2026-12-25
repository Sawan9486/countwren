/**
 * Every business name in the samples and the demo. All of them are invented.
 * This is the only place they are written: the sample data, the documents, the demo workspace and
 * the styleguide look them up by trade, so a rename is one change here and `pnpm samples:build`.
 */
interface Firm {
  name: string;
  /** Used in sample file names. */
  slug?: string;
  /** Starts its invoice numbers. */
  code?: string;
  /** What people call it for short. */
  short?: string;
  aliases?: string[];
  /** First line of its address. */
  street?: string;
  /** The name written by hand on its bills. */
  signature?: string;
}

const firms = <Key extends string>(list: Record<Key, Firm>) => list;

export const FIRMS = firms({
  practice: { name: "Quillon Bookkeeping" },

  // Clients of the practice
  pottery: {
    name: "Larkfield Pottery Studio",
    aliases: ["Larkfield Pottery", "Larkfield Studio"],
    street: "Unit 3, Larkfield Works",
  },
  florist: { name: "Juniper & Vine Florists", aliases: ["Juniper and Vine", "J&V Florists"] },
  interiors: {
    name: "Saffron Lane Interiors",
    short: "Saffron Lane",
    aliases: ["Saffron Lane", "Saffron Lane Interior Design"],
  },

  // Suppliers in the US
  flowers: { name: "Larkmoor Wholesale Flowers", slug: "larkmoor", code: "LWF" },
  packaging: { name: "Tallgrass Packaging Co.", slug: "tallgrass" },
  courier: { name: "Redbud Courier LLC", slug: "redbud", code: "RCL" },
  hosting: { name: "Ferncastle Hosting Inc.", slug: "ferncastle", code: "FH" },
  hardware: { name: "Mesquite Row Hardware", slug: "mesquite-row" },
  signs: { name: "Hollis & Pike Signs", slug: "hollis-pike", code: "HPS" },

  // Suppliers in the UK
  stationer: { name: "Harrow & Finch Stationers Ltd", slug: "harrow-finch", code: "HF" },
  parcels: { name: "Wrenfield Couriers Ltd", slug: "wrenfield", code: "WC" },
  clay: { name: "Ashby Moor Clay Supplies Ltd", slug: "ashby-moor", code: "AMC" },
  cafe: { name: "The Tin Lid Café", slug: "tin-lid" },
  electrician: { name: "Calder & Wye Electrical Ltd", slug: "calder-wye", code: "CW" },

  // Suppliers in India
  printer: { name: "Kesar Bagh Printers", slug: "kesar-bagh", code: "KBP" },
  cloud: { name: "Tungabhadra Cloud Services Pvt Ltd", slug: "tungabhadra", code: "TGC" },
  tiffin: { name: "Neemleaf Tiffin Co.", slug: "neemleaf-tiffin", code: "NT" },
  ironmonger: { name: "Tarangdeep Hardware", slug: "tarangdeep", signature: "R Tarang" },
  fabrics: { name: "Deccan Loom Furnishings", slug: "deccan-loom", code: "DLF" },
  transport: { name: "Indrayani Transport Co.", slug: "indrayani", code: "IND" },
});

export type FirmKey = keyof typeof FIRMS;

/** Turns "{courier.name}" and "{courier.code}-3391" into the real text. */
export function fillFirms(text: string): string {
  return text.replace(/\{(\w+)\.(\w+)\}/g, (token, key: string, part: string) => {
    const value = (FIRMS as Record<string, Firm | undefined>)[key]?.[part as keyof Firm];
    if (typeof value !== "string") throw new Error(`No firm has ${token}`);
    return value;
  });
}
