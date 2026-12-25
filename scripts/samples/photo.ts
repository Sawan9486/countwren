import seedrandom from "seedrandom";
import sharp from "sharp";

type Table = "oak" | "workbench" | "laminate" | "counter";

export interface PhotoSettings {
  table: Table;
  /** Degrees, clockwise. */
  rotate: number;
  /** How much narrower the far edge is, as a fraction. */
  keystone: number;
  /** Paper width as a fraction of the photo's width. */
  fill: number;
  /** Darkness of the shadow over the top, 0 to 1. */
  shadow: number;
  /** Position of a fold across the paper, as a fraction of its height. */
  fold?: number;
  noise: number;
  blur: number;
  quality: number;
  /** Red, green and blue multipliers. */
  light: [number, number, number];
}

export const PHOTOS: Record<string, PhotoSettings> = {
  S06: {
    table: "workbench",
    rotate: -1.6,
    keystone: 0.008,
    fill: 0.62,
    shadow: 0.08,
    noise: 3,
    blur: 0.5,
    quality: 80,
    light: [1.0, 0.99, 0.95],
  },
  S11: {
    table: "oak",
    rotate: 6.5,
    keystone: 0.07,
    fill: 0.6,
    shadow: 0.34,
    fold: 0.337,
    noise: 6,
    blur: 0.7,
    quality: 62,
    light: [1.02, 0.98, 0.9],
  },
  S16: {
    table: "laminate",
    rotate: 1.8,
    keystone: 0.012,
    fill: 0.6,
    shadow: 0.1,
    noise: 3.5,
    blur: 0.5,
    quality: 80,
    light: [0.98, 1.0, 1.02],
  },
  S17: {
    table: "counter",
    rotate: -3,
    keystone: 0.025,
    fill: 0.82,
    shadow: 0.18,
    noise: 4,
    blur: 0.5,
    quality: 82,
    light: [1.04, 0.98, 0.87],
  },
};

const W = 1800;
const H = 2400;

type Point = [number, number];
type Matrix = number[];

/** The projective transform that takes four points to four others (8 unknowns, solved directly). */
export function homography(from: Point[], to: Point[]): Matrix {
  const rows: number[][] = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i]!;
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let row = col; row < 8; row++)
      if (Math.abs(rows[row]![col]!) > Math.abs(rows[pivot]![col]!)) pivot = row;
    [rows[col], rows[pivot]] = [rows[pivot]!, rows[col]!];
    const lead = rows[col]![col]!;
    rows[col] = rows[col]!.map((n) => n / lead);
    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const factor = rows[row]![col]!;
      rows[row] = rows[row]!.map((n, k) => n - factor * rows[col]![k]!);
    }
  }
  return [...rows.map((row) => row[8]!), 1];
}

export function project(m: Matrix, [x, y]: Point): Point {
  const w = m[6]! * x + m[7]! * y + 1;
  return [(m[0]! * x + m[1]! * y + m[2]!) / w, (m[3]! * x + m[4]! * y + m[5]!) / w];
}

/** Small fast generator for per-pixel noise, seeded from the sample's id. */
function generator(seed: string) {
  let a = seedrandom(seed).int32();
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise between 0 and 1, from a repeating grid of random values. */
function smoothNoise(random: () => number) {
  const size = 256;
  const grid = Float32Array.from({ length: size * size }, random);
  const at = (x: number, y: number) => grid[(y & 255) * size + (x & 255)]!;
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const [tx, ty] = [ease(x - x0), ease(y - y0)];
    const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
    const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
    return top * (1 - ty) + bottom * ty;
  };
}

const mix = (a: number[], b: number[], t: number) => a.map((n, i) => n + (b[i]! - n) * t);
const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n));

/** The surface under the paper, drawn rather than photographed so nothing needs a licence. */
function tableColour(table: Table, noise: ReturnType<typeof smoothNoise>) {
  return (x: number, y: number): number[] => {
    if (table === "laminate") {
      const speck = noise(x / 3, y / 3) > 0.86 ? 0.35 : 0;
      return mix([58, 104, 122], [92, 140, 154], noise(x / 260, y / 260) * 0.6 + speck);
    }
    if (table === "workbench") {
      // Birch ply: pale, long soft grain, a pencil-dark scratch here and there.
      const wave = noise(x / 420, y / 60) * 9;
      const grain = 0.5 + 0.5 * Math.sin(y / 17 + wave + noise(x / 90, y / 9) * 2);
      const fine = noise(x / 60, y / 1.6);
      return mix([164, 122, 80], [206, 166, 118], clamp(grain * 0.45 + fine * 0.55));
    }
    // Planks: dark oak across the table, or a red-brown shop counter running up it.
    const along = table === "oak" ? x : y;
    const across = table === "oak" ? y : x;
    const width = table === "oak" ? 430 : 620;
    const plank = Math.floor(across / width);
    const inPlank = across - plank * width;
    const shift = plank * 977;
    const rings = noise((along + shift) / 520, across / 70) * 11;
    const grain =
      0.5 + 0.5 * Math.sin(across / 13 + rings + noise((along + shift) / 130, across / 7) * 2.4);
    const pores = noise((along + shift) / 48, across / 1.7);
    const [dark, light] =
      table === "oak"
        ? [
            [66, 42, 26],
            [136, 94, 58],
          ]
        : [
            [84, 40, 24],
            [152, 82, 48],
          ];
    const tone = grain * 0.4 + pores * 0.45 + noise(plank * 7.3, 1.5) * 0.25;
    const colour = mix(dark!, light!, clamp(tone));
    const gap = Math.min(inPlank, width - inPlank);
    return gap < 5 ? mix([20, 12, 8], colour, gap / 7) : colour;
  };
}

export interface Photo {
  jpeg: Buffer;
  /** Takes a point on the paper (fractions) to a point on the photo (fractions). */
  place: (point: Point) => Point;
}

/** Puts a flat render of a paper document on a table and photographs it. Seeded, so repeatable. */
export async function photograph(png: Buffer, id: string, s: PhotoSettings): Promise<Photo> {
  const paper = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: pw, height: ph } = paper.info;
  const random = generator(id);
  const noise = smoothNoise(random);

  // Where the four corners of the paper land.
  const scale = Math.min((W * s.fill) / pw, (H * 0.93) / ph);
  const [halfW, halfH] = [(pw * scale) / 2, (ph * scale) / 2];
  const angle = (s.rotate * Math.PI) / 180;
  const corner = (x: number, y: number): Point => {
    const near = 1 + (y > 0 ? s.keystone : -s.keystone);
    const [px, py] = [x * near, y];
    return [
      W / 2 + px * Math.cos(angle) - py * Math.sin(angle),
      H / 2 + px * Math.sin(angle) + py * Math.cos(angle),
    ];
  };
  const quad = [
    corner(-halfW, -halfH),
    corner(halfW, -halfH),
    corner(halfW, halfH),
    corner(-halfW, halfH),
  ];
  const flat: Point[] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const toPhoto = homography(flat, quad);
  const toPaper = homography(quad, flat);

  // The paper's outline, blurred twice: a tight contact shadow and a wide soft one.
  const outline = quad.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const shadowMask = (dx: number, dy: number, blur: number) =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#000"/><polygon transform="translate(${dx} ${dy})" points="${outline}" fill="#fff"/></svg>`,
      ),
    )
      .blur(blur)
      .extractChannel(0)
      .raw()
      .toBuffer();
  const [tight, wide] = await Promise.all([shadowMask(7, 9, 7), shadowMask(26, 34, 34)]);

  const table = tableColour(s.table, noise);
  const out = Buffer.alloc(W * H * 3);
  const { data } = paper;
  // Gentle ripples along the paper's edges, so they aren't ruler straight.
  const ripple = (t: number, side: number) => (noise(t * 9 + side * 40, side * 13) - 0.5) * 0.006;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const at = y * W + x;
      const [u, v] = project(toPaper, [x + 0.5, y + 0.5]);
      const edge = Math.min(
        (u - ripple(v, 1)) * pw,
        (1 - u - ripple(v, 2)) * pw,
        (v - ripple(u, 3)) * ph,
        (1 - v - ripple(u, 4)) * ph,
      );
      const cover = clamp(edge * scale + 0.5);
      let rgb: number[] = [0, 0, 0];

      if (cover < 1) {
        const dark = 1 - (tight[at]! / 255) * 0.42 - (wide[at]! / 255) * 0.3;
        rgb = table(x, y).map((n) => n * dark);
      }
      if (cover > 0) {
        const px = clamp(u * pw - 0.5, 0, pw - 1.001);
        const py = clamp(v * ph - 0.5, 0, ph - 1.001);
        const [x0, y0] = [Math.floor(px), Math.floor(py)];
        const [tx, ty] = [px - x0, py - y0];
        // Curl: light rolls over the paper from left to right and up its length.
        let shade =
          0.955 + 0.035 * Math.sin(u * 3.4 + v * 2.1 + 0.6) + (noise(u * 5, v * 9) - 0.5) * 0.045;
        if (s.fold !== undefined) {
          // A crease that isn't quite level: a bright ridge, a dark valley, and a tilt above it.
          const d = (v - s.fold - (u - 0.5) * 0.012) * ph * scale;
          shade *= d < 0 ? 0.93 : 1 + 0.035 * Math.exp(-d / 60);
          shade += 0.16 * Math.exp(-((d + 3) ** 2) / 7) - 0.4 * Math.exp(-((d - 4) ** 2) / 22);
        }
        const sheet = [0, 1, 2].map((c) => {
          const i = (y0 * pw + x0) * 3 + c;
          const top = data[i]! * (1 - tx) + data[i + 3]! * tx;
          const bottom = data[i + pw * 3]! * (1 - tx) + data[i + pw * 3 + 3]! * tx;
          let value = top * (1 - ty) + bottom * ty;
          if (s.fold !== undefined) {
            // Ink cracks along a fold, so the text there is partly lost.
            const d = Math.abs((v - s.fold - (u - 0.5) * 0.012) * ph * scale);
            const lost = Math.exp(-(d * d) / 90) * clamp((u - 0.42) * 4) * 0.9;
            value += (246 - value) * lost;
          }
          return value * shade * 0.965;
        });
        rgb = mix(rgb, sheet, cover);
      }

      // Room light: brighter to the lower right, the phone's own shadow across the top, dark corners.
      const [nx, ny] = [x / W, y / H];
      const diagonal = clamp((0.52 - ny - (nx - 0.5) * 0.34) / 0.3);
      const phone = 1 - s.shadow * diagonal * diagonal * (3 - 2 * diagonal);
      const corners = 1 - 0.22 * ((nx - 0.5) ** 2 + (ny - 0.5) ** 2) * 1.6;
      const room = (0.94 + 0.08 * nx + 0.05 * ny) * phone * corners;
      for (let c = 0; c < 3; c++) out[at * 3 + c] = clamp(rgb[c]! * room * s.light[c]!, 0, 255);
    }
  }

  // The lens softens the scene; the sensor adds its noise after that.
  const soft = await sharp(out, { raw: { width: W, height: H, channels: 3 } })
    .blur(Math.max(0.3, s.blur))
    .raw()
    .toBuffer();
  for (let i = 0; i < soft.length; i += 3) {
    const shared = Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.2832 * random());
    for (let c = 0; c < 3; c++) {
      const own = (random() + random() - 1) * 1.4;
      soft[i + c] = clamp(soft[i + c]! + (shared * 0.75 + own) * s.noise, 0, 255);
    }
  }
  const jpeg = await sharp(soft, { raw: { width: W, height: H, channels: 3 } })
    .jpeg({ quality: s.quality })
    .toBuffer();
  return {
    jpeg,
    place: (point) => {
      const [x, y] = project(toPhoto, point);
      return [x / W, y / H];
    },
  };
}
