import { statSync } from "node:fs";
const mb = statSync(`${process.env.OUT_DIR ?? "dist"}/index.html`).size / 1024 / 1024;
console.log(`HTML ${mb.toFixed(2)}MB（警告 28MB、上限 30MB）`);
if (mb > 30 && !process.env.STRESS_MB) { console.error("容量の上限を超えました"); process.exit(1); }
if (mb > 28) console.warn("容量が上限に近づいています");
