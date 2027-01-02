import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import { duel } from "../sim/duel";
import { STYLES, survey } from "../sim/economy";
import tuning from "../../src/data/player.json";
import type { PlayerTuning } from "../../src/core/sim/world";

// `npm run sim` で表を出す。数値を変えたら見直す
type Key = keyof typeof STYLES;
const all = Object.fromEntries(Object.entries(STYLES).map(([key, style]) => [key, survey(style, 200)])) as Record<Key, ReturnType<typeof survey>>;
const { rent } = economy.upkeep;

if (process.env.SIM) for (const key of Object.keys(all) as Key[]) {
  const { found, lent, stuck, maxDebt, freeDays, credits, left, events } = all[key];
  console.log(STYLES[key].name, { 週ごとの1日の稼ぎ: found.join(" "), 立て替えた人: lent, 返済に8日以上: stuck, 借金の最大: maxDebt, 無料で済ませた日: freeDays, 最後の所持金: credits, 残りの強化費: left });
  console.log(Object.entries(events).map(([k, e]) => `${k} ${Math.round(e.rate * 100)}%・${e.day}日目`).join("、"));
}

describe("50日の暮らしの試算（200人ずつ）", () => {
  it.each(["standard", "gunner", "expert"] as const)("%s：資金が破綻しない。立て替えは家賃1回分までで、1週間以内に返せる", (key) => {
    expect(all[key].maxDebt).toBeLessThanOrEqual(rent);
    expect(all[key].stuck).toBe(0);
    expect(all[key].lent).toBeLessThan(0.4);
    expect(all[key].freeDays).toBeLessThan(1);
  });
  it("近場だけを回る慎重な人も、暮らしていける", () => {
    expect(all.careful.stuck).toBeLessThan(0.03);
    expect(all.careful.freeDays).toBeLessThan(1);
  });
  it("苦手な人も、借金は上限で止まり、稼ぎが週ごとに細っていかない", () => {
    expect(all.poor.maxDebt).toBeLessThanOrEqual(economy.debtMax);
    expect(all.poor.found[6]).toBeGreaterThan((all.poor.found[0] ?? 0) * 0.9);
  });
  it("標準の人は、3週間ほどで回収車を倒す。銃を優先すれば、50日のうちに改修拳銃まで届く", () => {
    expect(all.standard.events.boss?.rate).toBeGreaterThan(0.95);
    expect(all.standard.events.boss?.day).toBeLessThanOrEqual(24);
    expect(all.gunner.events.gun2?.rate).toBeGreaterThan(0.85);
  });
  it("得意な人でも、50日で買う物がなくならない", () => {
    expect(all.expert.left).toBeGreaterThan(10_000);
    expect(all.expert.credits).toBeLessThan(5000);
  });
  it("試算の元の戦い：腕前が低いほど傷を受け、銃を強くすると弾と傷が減る", () => {
    const hits = (key: Key, power: number, what: "hits" | "shots"): number => Array.from({ length: 60 }, (_, i) => duel("EN-R1-01", { ...(tuning as unknown as PlayerTuning), power }, STYLES[key].hand, i)[what]).reduce((a, b) => a + b, 0);
    expect(hits("poor", 12, "hits")).toBeGreaterThan(hits("standard", 12, "hits"));
    expect(hits("standard", 12, "hits")).toBeGreaterThan(hits("expert", 12, "hits"));
    expect(hits("standard", 24, "shots")).toBeLessThan(hits("standard", 12, "shots"));
  });
});
