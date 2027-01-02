import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { viteSingleFile } from "vite-plugin-singlefile";

const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const ASSETS = ["player.webp", "PL-A1.webp", "PL-A2.webp", "foes.webp", "fx.webp", "icons.webp", "BG-R1-FAR.webp", "BG-R1-MID.webp", "BG-R1-NEAR.webp", "BG-R1-IN.webp", "TL-R1-GND.webp", "TL-R1-WAL.webp", "BG-R2-FAR2.webp", "BG-R2-MID.webp", "BG-R2-NEAR2.webp", "BG-R2-IN.webp", "TL-R2-GND.webp", "TL-R2-WAL.webp", "BG-R3-FAR2.webp", "BG-R3-MID2.webp", "BG-R3-NEAR2.webp", "BG-R3-IN2.webp", "TL-R3-GND.webp", "TL-R3-WAL.webp", "tiles.webp", "HB-ROOM-1.webp", "HB-ROOM-2.webp", "HB-OUT.webp", "EV-R3.webp", "hub.webp", "font-hand.woff2", "sounds.bin"];

/** 素材をJSに混ぜず、HTML末尾のテキストとして置く。STRESS_MB で模擬素材を足せる。 */
function embedAssets(): Plugin {
  return {
    name: "embed-assets",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const list = ASSETS.map((name) => [name, readFileSync(`assets/${name}`)] as const);
        const stress = Number(process.env.STRESS_MB ?? 0);
        const extra = Array.from({ length: stress }, (_, i) => [`stress-${i}`, randomBytes(1024 * 1024)] as const);
        const tags = [...list, ...extra]
          .map(([name, bytes]) => `<script type="text/plain" data-asset="${name}">${bytes.toString("base64")}</script>`)
          .join("\n");
        // 置換文字列の $ が解釈されないよう関数で渡す
        return html.replace("<!--assets-->", () => tags);
      },
    },
  };
}

export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [viteSingleFile({ removeViteModuleLoader: true }), embedAssets()],
  build: { target: "es2022", outDir: process.env.OUT_DIR ?? "dist", emptyOutDir: true },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
