/** 装填の7コマの時間の割合：つかむ、抜く、手を下ろす、腰の袋、持ち上げる、押し込む、レバーを引く */
const PARTS = [130, 150, 90, 200, 140, 220, 150];
/** 前後の、銃を胸元へ引き寄せる時間と構え直す時間の割合 */
const EASE = 0.06;

export interface ReloadPose {
  /** 腕のコマ。null なら普段の構えの腕 */
  arm: number | null;
  /** 銃を引き寄せた度合い（0〜1） */
  pull: number;
  /** 弾倉が銃に入っているか */
  loaded: boolean;
}

/** 装填の進み具合（0〜1）から、腕と銃の状態を決める。 */
export function reloadPose(progress: number): ReloadPose {
  const pull = Math.max(0, Math.min(1, progress / EASE, (1 - progress) / EASE));
  if (pull < 1) return { arm: null, pull, loaded: true };
  let t = ((progress - EASE) / (1 - EASE * 2)) * PARTS.reduce((a, b) => a + b, 0);
  let arm = 0;
  while (arm < PARTS.length - 1 && t >= (PARTS[arm] ?? 0)) t -= PARTS[arm++] ?? 0;
  return { arm, pull, loaded: arm === 6 };
}
