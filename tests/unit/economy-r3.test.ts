import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import type { Style } from "../sim/economy";
import { STYLES, survey } from "../sim/economy";

// 放水路の扉を開けたあと、エリア3へ進む人の暮らし。`npm run sim` で表を出す
const LENGTH = 110, PEOPLE = 60;
const far = (style: Style) => {
  const s = survey({ ...style, onward: true, deep: true }, PEOPLE, LENGTH);
  const middle = (v: number[]): number => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 999;
  const wage = (area: number): number => { const d = s.runs.flatMap((r) => r.days.filter((o) => o.area === area && !(area === 0 && o.day < (r.when.r2 ?? 0) - 10))); return d.reduce((n, o) => n + o.found, 0) / d.length; };
  return { ...s, wage, lag: (key: string) => middle(s.runs.map((r) => (r.when[key] && r.when.r3 ? r.when[key] - r.when.r3 : 999))), cash: [10, 20, 30, 40].map((n) => middle(s.runs.map((r) => r.days[(r.when.r3 ?? 0) + n]?.credits ?? 0))) };
};
const all = { standard: far(STYLES.standard), gear: far({ ...STYLES.standard, gear: true }), expert: far(STYLES.expert) };
const NAMES = { standard: "安い物から", gear: "装備を優先", expert: "得意" };
if (process.env.SIM) for (const key of Object.keys(all) as (keyof typeof all)[]) {
  const s = all[key], after = s.runs.flatMap((r) => r.days.filter((d) => d.area === 2));
  console.log(NAMES[key], `エリア3へ ${s.events.r3?.day}日目。1日の稼ぎ ${[0, 1, 2].map((n) => Math.round(s.wage(n))).join(" → ")}C、倒れた割合 ${(after.filter((d) => d.down).length / after.length).toFixed(2)}、引き返した割合 ${(after.filter((d) => d.fled).length / after.length).toFixed(2)}、借金の最大 ${s.maxDebt}、所持金（10・20・30・40日後） ${s.cash.join(" ")}、残りの強化費 ${s.left}`);
  console.log("  着いてからの日数：", ["light", "rifle", "gun2", "sniper", "room", "toll", "nest"].map((k) => `${k} ${s.lag(k)}日（${Math.round((s.events[k]?.rate ?? 0) * 100)}%）`).join("、"));
}

describe(`エリア3の暮らしの試算（${PEOPLE}人ずつ、${LENGTH}日）`, () => {
  it("資金が破綻しない。立て替えは家賃1回分までで、1週間以内に返せる", () => {
    for (const s of Object.values(all)) expect([s.maxDebt <= economy.upkeep.rent, s.stuck, s.freeDays < 1]).toEqual([true, 0, true]);
  });
  it("稼ぎは、エリア2の1.2〜1.6倍になる。荷物の枠は同じなので、品の値段の差（約1.8倍）ほどは開かない", () => {
    for (const s of Object.values(all)) {
      expect(s.wage(2) / s.wage(1)).toBeGreaterThan(1.2);
      expect(s.wage(2) / s.wage(1)).toBeLessThan(1.6);
    }
  });
  it("着いてから1か月ほどでカエリビトを倒し、望遠猟銃を組み立てる。部屋の手入れと検問散弾銃は、その後になる", () => {
    for (const s of Object.values(all)) expect([s.lag("nest") <= 35, s.lag("sniper") <= 40, s.lag("room") <= 50, s.lag("nest") >= 7]).toEqual([true, true, true, true]);
    expect(all.expert.lag("toll")).toBeLessThanOrEqual(40);
  });
  it("着いてから30日たっても金が余らず、買う物が残っている", () => {
    for (const s of Object.values(all)) expect([s.cash[2]! < 6000, s.left > 2000], String(s.cash)).toEqual([true, true]);
  });
});
