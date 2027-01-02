import type { Region } from "../core/region";
import { Atlas } from "../core/region";
import r1 from "./region-r1.json";
import r2 from "./region-r2.json";
import r3 from "./region-r3.json";

/** 第1隔離壁に近い順 */
export const REGIONS = [r1, r2, r3] as unknown as Region[];
export const ATLASES = REGIONS.map((r) => new Atlas(r, REGIONS));
export const HOME = ATLASES[0] as Atlas;
/** その部屋のあるエリア */
export const atlasOf = (room: string): Atlas => ATLASES.find((a) => a.has(room)) ?? HOME;
