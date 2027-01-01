import type { ButtonId } from "./pad-model";

/** gun は、画面ではスティックの長押し */
type KeyId = ButtonId | "gun";
const BUTTONS: Record<string, KeyId> = { Space: "jump", KeyJ: "fire", KeyK: "dodge", KeyR: "reload", KeyH: "heal", KeyE: "use", KeyQ: "swap", KeyF: "gun" };
const AXES: Record<string, [number, number]> = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
};

export class Keyboard {
  private readonly held = new Set<string>();
  private readonly pressed = new Set<KeyId>();
  enabled = false;

  constructor(target: Window, onEscape: () => void, onBag: () => void, onMap: () => void) {
    target.addEventListener("keydown", (e) => {
      if (e.code === "Escape") return onEscape();
      if (e.code === "KeyI" && !(e.target as Element).closest?.("textarea")) return e.repeat ? undefined : onBag();
      if (e.code === "KeyM" && !(e.target as Element).closest?.("textarea")) return e.repeat ? undefined : onMap();
      if (!this.enabled || !(e.code in BUTTONS || e.code in AXES)) return;
      e.preventDefault();
      const id = BUTTONS[e.code];
      if (id && !e.repeat) this.pressed.add(id);
      this.held.add(e.code);
    });
    target.addEventListener("keyup", (e) => this.held.delete(e.code));
  }

  axis(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      const a = AXES[code];
      if (a) {
        x += a[0];
        y += a[1];
      }
    }
    return { x: Math.sign(x), y: Math.sign(y) };
  }

  isHeld(id: KeyId): boolean {
    for (const code of this.held) if (BUTTONS[code] === id) return true;
    return false;
  }

  take(id: KeyId): boolean {
    return this.pressed.delete(id);
  }

  releaseAll(): void {
    this.held.clear();
    this.pressed.clear();
  }
}
