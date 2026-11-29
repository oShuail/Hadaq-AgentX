// The pictures of Qasr Salwa's main wall (W01) that the camera view and the damage map draw on (owner: Omar), and the
// maths that puts the wall-zone grid and the detection boxes onto them.
//
// Each picture says where the wall face sits in it: `quad` = the wall's four corners in picture pixels, in the order
// top-left (column 1, top), top-right (column 8, top), bottom-right (column 8, base), bottom-left (column 1, base),
// as someone facing the facade sees them. To use a real photo: put it in public/camera/, open it in any image viewer,
// read those four corners off in pixels and change the entry below. Nothing else changes.
//
// Detections come from the fixed camera's own frames, where the wall sits at `wall_bbox_px` (registry camera entry):
// a box there becomes fractions of the wall (u across from column 1, v down from the top), and the fractions are
// mapped onto any picture's quad.

export type Pt = [number, number];

export interface WallPicture {
  url: string;
  w: number;
  h: number;
  quad: [Pt, Pt, Pt, Pt]; // TL, TR, BR, BL of the wall face
}

/** The fixed camera on its pole, looking at the facade from above and to the side. */
export const CCTV_PICTURE: WallPicture = {
  url: "/camera/b01_cctv.jpg",
  w: 1600,
  h: 900,
  quad: [[440, 407], [1222, 430], [1212, 640], [447, 561]],
};

/** Straight on, for the damage map. */
export const FRONT_PICTURE: WallPicture = {
  url: "/camera/b01_front.jpg",
  w: 960,
  h: 340,
  quad: [[57, 94], [901, 94], [903, 280], [57, 280]],
};

/** A point on the wall (u: 0 at column 1 to 1 at the last column; v: 0 at the top to 1 at the base) in the picture. */
export function wallPoint(p: WallPicture, u: number, v: number): Pt {
  const [tl, tr, br, bl] = p.quad;
  const top: Pt = [tl[0] + (tr[0] - tl[0]) * u, tl[1] + (tr[1] - tl[1]) * u];
  const bot: Pt = [bl[0] + (br[0] - bl[0]) * u, bl[1] + (br[1] - bl[1]) * u];
  return [top[0] + (bot[0] - top[0]) * v, top[1] + (bot[1] - top[1]) * v];
}

/** The four corners of the wall-fraction rectangle [u0, u1] x [v0, v1] in the picture. */
export function wallQuad(p: WallPicture, u0: number, v0: number, u1: number, v1: number): [Pt, Pt, Pt, Pt] {
  return [wallPoint(p, u0, v0), wallPoint(p, u1, v0), wallPoint(p, u1, v1), wallPoint(p, u0, v1)];
}

/** One zone (row 1 = base, column 1 = left) as wall fractions. */
export function zoneFractions(row: number, col: number, rows: number, cols: number) {
  return { u0: (col - 1) / cols, u1: col / cols, v0: (rows - row) / rows, v1: (rows - row + 1) / rows };
}

/** A box in the fixed camera's own frame as wall fractions (clamped to the wall). */
export function boxFractions(bbox: number[], wallBox: number[]) {
  const [wx0, wy0, wx1, wy1] = wallBox;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return {
    u0: clamp((bbox[0] - wx0) / (wx1 - wx0)),
    v0: clamp((bbox[1] - wy0) / (wy1 - wy0)),
    u1: clamp((bbox[2] - wx0) / (wx1 - wx0)),
    v1: clamp((bbox[3] - wy0) / (wy1 - wy0)),
  };
}

/** Where a zone id (…-R2C5) sits, as wall fractions, or null. */
export function zoneIdFractions(zoneId: string, rows: number, cols: number) {
  const m = zoneId.match(/R(\d+)C(\d+)$/);
  return m ? zoneFractions(Number(m[1]), Number(m[2]), rows, cols) : null;
}

export const points = (q: Pt[]) => q.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
