# Geminiに渡すもの：散弾のアイコン（1枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☐ | 1 | `IC-AMM-SG` | ショットガンの弾、赤い散弾2発 | ① [`AMMO-GUIDE`](guide/AMMO-GUIDE.png) ② `IC-ITM-01` | 1:1 |

- **新しい会話**で頼む。大きいサイズを選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `IC-AMM-SG.png`。

## 貼り付ける文

### 1. IC-AMM-SG　散弾のアイコン

添付：① `AMMO-GUIDE` ② `IC-ITM-01`　／　比率：1:1

```text
Create one single item icon for a 2D game: TWO SHOTGUN SHELLS.

The FIRST attached image is a rough draft. Keep its composition: exactly two shells, the left one in front and leaning to the left, the right one behind it and leaning slightly to the right, same size and position in the frame, brass ends at the bottom. Redraw them as finished art, with much richer detail than the draft.
The SECOND attached image is a finished icon sheet from the same game. Match its pixel art style, pixel size, outline weight, lighting angle and level of detail exactly. Take only the style. Draw none of its objects and do not draw a sheet.

Each shell is a short, thick cylinder with the real proportions of a 12 gauge shell:
- The upper two thirds is a faded brick-red hull with fine vertical ribs, scuffs, scratches and grime. The red must stay clearly visible.
- The top end is closed by a folded star crimp. No bullet tip, no pointed end.
- The lower third is a worn brass head with dents, tarnish and a slightly wider rim at the very bottom.
- They look reloaded by hand from scrap: on the front shell only, one narrow strip of dirty cloth tape around the hull.

The icon is shown at only 40 pixels in the game, so the silhouette must be bold and simple, and the red hull and the brass head must be easy to tell apart. The two shells may overlap a little, but both must be recognizable.

High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, limited muted palette, soft light from the upper left. Dark brown outlines, never pure black.
Centered, filling about 75 percent of the image, nothing cut off at the edges.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the shells.
No text, no letters, no numbers, no logos, no markings, no hands, no gun, no box, no other objects. No drop shadow, no glow, no blur, no border, no grid lines, no watermark.
Aspect ratio 1:1.
```

## 届いたら

- `assets-raw/IC-AMM-SG.png`（または .jpg）に置いて `node tools/build-assets.mjs` を流すと、下書き（`assets-raw/draft/IC-AMM-SG.png`）の代わりに使われる。大きさは `tools/asset-recipe.json` の `icons.extra` の `scale` で合わせる（下書きは256px用の値）。
- 店、簡易拠点、落ちている弾の3か所で、40px前後でも赤い筒と真鍮の底が見分けられるか確かめる。
