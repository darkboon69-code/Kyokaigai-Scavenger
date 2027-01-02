import type { Dye } from "./dye";
import { dye } from "./dye";

export type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
/** 上の段階の服。frames はできあがりのコマ、parts はその上に重ねる肩当てと膝当て */
export interface SuitArt extends Dye { size: number[]; frames: Record<string, Frame>; parts: Record<string, Frame> }

/** 最初の服の絵を染め、部品を重ねて、その服のコマを並べた1枚にする */
export function sew(art: SuitArt, base: ImageBitmap, frames: Record<string, Frame>, parts: ImageBitmap): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), [w = 1, h = 1] = art.size;
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return canvas;
  const lay = (image: ImageBitmap, from: Record<string, Frame>): void => {
    for (const [name, to] of Object.entries(art.frames)) {
      const f = from[name];
      if (f) g.drawImage(image, f[0], f[1], f[2], f[3], to[0] + to[4] - f[4], to[1] + to[5] - f[5], f[2], f[3]);
    }
  };
  lay(base, frames);
  const image = g.getImageData(0, 0, w, h);
  dye(image.data, art);
  g.putImageData(image, 0, 0);
  lay(parts, art.parts);
  return canvas;
}
