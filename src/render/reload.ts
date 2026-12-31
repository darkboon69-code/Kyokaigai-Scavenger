/** 装填の7コマの時間の割合：つかむ、抜く、手を下ろす、腰の袋、持ち上げる、押し込む、レバーを引く */
const PARTS = [130, 150, 90, 200, 140, 220, 150];
/** 散弾を1発ずつ込める動き：腰の袋、持ち上げる、押し込む、を3回くり返し、最後に先台を引く。[腕のコマ, 上へ回す角度, 時間の割合] */
const SHELLS: [arm: number, turn: number, part: number][] = [...Array.from({ length: 3 }, () => [[3, 0, 130], [2, 16, 70], [2, 40, 170]] as [number, number, number][]).flat(), [2, 40, 230]];
/** 前後の、銃を胸元へ引き寄せる時間と構え直す時間の割合 */
const EASE = 0.06;

export interface ReloadPose {
  /** 腕のコマ。null なら普段の構えの腕 */
  arm: number | null;
  /** 銃を引き寄せた度合い（0〜1） */
  pull: number;
  /** 腕を上へ回す角度 */
  turn: number;
  /** 先台を手前へ引いた度合い（0〜1） */
  pump: number;
  /** 弾倉が銃に入っているか */
  loaded: boolean;
}

/** 装填の進み具合（0〜1）から、腕と銃の状態を決める。 */
export function reloadPose(progress: number, style: "mag" | "shell" = "mag"): ReloadPose {
  const pull = Math.max(0, Math.min(1, progress / EASE, (1 - progress) / EASE));
  if (pull < 1) return { arm: null, turn: 0, pump: 0, pull, loaded: true };
  const parts = style === "mag" ? PARTS : SHELLS.map(([, , part]) => part);
  let t = ((progress - EASE) / (1 - EASE * 2)) * parts.reduce((a, b) => a + b, 0);
  let arm = 0;
  while (arm < parts.length - 1 && t >= (parts[arm] ?? 0)) t -= parts[arm++] ?? 0;
  if (style === "shell") {
    const [frame, turn, part] = SHELLS[arm] ?? [3, 0, 1];
    return { arm: frame, turn, pump: arm === SHELLS.length - 1 ? Math.sin((Math.PI * t) / part) : 0, pull, loaded: false };
  }
  return { arm, turn: 0, pump: 0, pull, loaded: arm === 6 };
}
