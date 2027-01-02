import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import type { Style } from "../sim/economy";
import { STYLES, survey } from "../sim/economy";

// 回収車を倒したあと、エリア2へ進む人の暮らし。`npm run sim` で表を出す
const LENGTH = 90, PEOPLE = 80;
const far = (style: Style): ReturnType<typeof survey> & { lag: (key: string) => number; cash: number[] } => {
  const s = survey({ ...style, onward: true }, PEOPLE, LENGTH);
  const middle = (v: number[]): number => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 999;
  return { ...s, lag: (key) => middle(s.runs.map((r) => (r.when[key] && r.when.r2 ? r.when[key] - r.when.r2 : 999))), cash: [10, 20, 30, 40].map((n) => middle(s.runs.map((r) => r.days[(r.when.r2 ?? 0) + n]?.credits ?? 0))) };
};
const all = { standard: far(STYLES.standard), gear: far({ ...STYLES.standard, gear: true }), expert: far(STYLES.expert) };
const NAMES = { standard: "安い物から", gear: "装備を優先", expert: "得意" };
const wage = (key: keyof typeof all, after: boolean): number => {
  const days = all[key].runs.flatMap((r) => r.days.filter((d) => r.when.r2 && (after ? d.far : d.day < r.when.r2 && d.day > r.when.r2 - 10)));
  return days.reduce((n, d) => n + d.found, 0) / days.length;
};
if (process.env.SIM) for (const key of Object.keys(all) as (keyof typeof all)[]) {
  const s = all[key], after = s.runs.flatMap((r) => r.days.filter((d) => d.far));
  console.log(NAMES[key], `エリア2へ ${s.events.r2?.day}日目。1日の稼ぎ ${Math.round(wage(key, false))} → ${Math.round(wage(key, true))}C、倒れた割合 ${(after.filter((d) => d.down).length / after.length).toFixed(2)}、引き返した割合 ${(after.filter((d) => d.fled).length / after.length).toFixed(2)}、借金の最大 ${s.maxDebt}、所持金（10・20・30・40日後） ${s.cash.join(" ")}、残りの強化費 ${s.left}`);
  console.log("  着いてからの日数：", ["gas", "pass", "light", "rifle", "gun2", "bag3"].map((k) => `${k} ${s.lag(k)}日（${Math.round((s.events[k]?.rate ?? 0) * 100)}%）`).join("、"));
}

describe(`エリア2の暮らしの試算（${PEOPLE}人ずつ、${LENGTH}日）`, () => {
  it("資金が破綻しない。立て替えは家賃1回分までで、1週間以内に返せる", () => {
    for (const s of Object.values(all)) expect([s.maxDebt <= economy.upkeep.rent, s.stuck, s.freeDays < 1]).toEqual([true, 0, true]);
  });
  it("稼ぎは、エリア1の終わりの1.5〜2.5倍になる", () => {
    for (const key of Object.keys(all) as (keyof typeof all)[]) {
      const rate = wage(key, true) / wage(key, false);
      expect(rate, key).toBeGreaterThan(1.5);
      expect(rate, key).toBeLessThan(2.5);
    }
  });
  it("防毒フィルタと通行証は1週間ほどで、小銃は12回、軽装タクティカルは16回ほどの出撃で届く", () => {
    const { gear } = all;
    expect([gear.lag("gas") <= 4, gear.lag("pass") <= 8, gear.lag("rifle") <= 12, gear.lag("light") <= 16]).toEqual([true, true, true, true]);
  });
  it("着いてから40日たっても、金が余らず、買う物が残っている", () => {
    for (const s of [all.standard, all.expert]) expect([s.cash[3]! < 6000, s.left > 2000]).toEqual([true, true]);
  });
});
