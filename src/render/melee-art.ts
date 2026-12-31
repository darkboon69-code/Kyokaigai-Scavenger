/** 近接武器の仮の絵。握りが原点で、右向き。Geminiの絵が届いたら差し替える。 */
const D = 2;
const PAD = 4;
type Pen = (color: string, x: number, y: number, w: number, h: number) => void;
interface Art { box: [left: number, right: number, up: number, down: number]; draw(pen: Pen): void }

const INK = "#2b2320", IRON = "#7d8482", LIGHT = "#b4bab4", RUST = "#8a4f33", TAPE = "#a3977c", WOOD = "#6d4c35", RED = "#a3402f";
const ART: Record<string, Art> = {
  "W-KN-1": { box: [8, 36, 5, 5], draw(p) {
    p(WOOD, -7, -2, 14, 5); p(TAPE, -4, -2, 6, 5); p(RUST, 7, -4, 2, 9);
    p(IRON, 9, -3, 20, 6); p(LIGHT, 9, 1, 20, 2); p(IRON, 29, -1, 4, 4); p(LIGHT, 33, 1, 2, 2);
  } },
  "W-BL-1": { box: [10, 54, 7, 7], draw(p) {
    p(IRON, -9, -2, 56, 5); p(LIGHT, 8, -2, 38, 1); p(TAPE, -8, -2, 17, 5); p(RUST, 18, 0, 9, 3); p(RUST, 33, -2, 4, 2);
    p(IRON, 42, -5, 10, 11); p(RUST, 44, -5, 3, 11); p(LIGHT, 48, -4, 3, 2);
  } },
  "W-BD-1": { box: [9, 60, 7, 8], draw(p) {
    p(WOOD, -8, -2, 17, 6); p(TAPE, -3, -2, 4, 6); p(RED, 8, -4, 3, 10);
    p(IRON, 11, -4, 34, 9); p(IRON, 45, -5, 10, 11); p(IRON, 55, -3, 3, 7); p(LIGHT, 11, 4, 40, 2); p(RUST, 20, -4, 8, 3); p(RUST, 40, -2, 5, 3);
  } },
  "W-PL-1": { box: [42, 90, 7, 7], draw(p) {
    p(WOOD, -40, -2, 104, 4); p(IRON, -40, -2, 5, 4); p(TAPE, -10, -2, 16, 4); p(RED, 52, -3, 4, 10); p(TAPE, 57, -3, 9, 6);
    p(IRON, 66, -4, 10, 8); p(IRON, 76, -3, 7, 6); p(LIGHT, 66, 2, 14, 2); p(LIGHT, 83, -1, 5, 2);
  } },
  "W-HM-1": { box: [18, 64, 17, 17], draw(p) {
    p(WOOD, -16, -2, 62, 5); p(TAPE, -12, -2, 14, 5); p(IRON, 40, -4, 5, 9);
    p(IRON, 45, -15, 15, 30); p(LIGHT, 45, -15, 15, 3); p(RUST, 47, -6, 11, 6); p(LIGHT, 57, -10, 2, 20); p(RUST, 45, 11, 15, 4);
  } },
};

export interface MeleeArt { canvas: HTMLCanvasElement; ax: number; ay: number; density: number }

export function meleeArt(id: string): MeleeArt | null {
  const art = ART[id];
  if (!art) return null;
  const [l, r, u, d] = art.box;
  const canvas = document.createElement("canvas");
  canvas.width = (l + r + PAD * 2) * D;
  canvas.height = (u + d + PAD * 2) * D;
  const g = canvas.getContext("2d");
  if (g) {
    const paint = (grow: number, one?: string): void => art.draw((color, x, y, w, h) => {
      g.fillStyle = one ?? color;
      g.fillRect((x + l + PAD - grow) * D, (y + u + PAD - grow) * D, (w + grow * 2) * D, (h + grow * 2) * D);
    });
    paint(1, INK); // 外側の縁
    paint(0);
  }
  return { canvas, ax: (l + PAD) * D, ay: (u + PAD) * D, density: D };
}
