# 解析機・調理コンロ・未鑑定品の依頼書

いまゲームに入っているのは下書きの絵（`tools/draft_hub.py` が作る）。届いた絵を `assets-raw/` に同じ名前で置けば差し替わる。1枚ごとに新しいチャットで頼む。

### 1. HB-ANL　解析機（4段階）

添付：`ST-00`、`HB-ANL-DRAFT`、`HB-BNC`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference. Take only the style from it, not its subject.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Leave a clear margin at the bottom right corner of the image.
The second attached image is a rough placeholder that shows only the idea and the size of each stage. Redraw everything from scratch in the finished style. Do not copy its flat shapes.
The third attached image is finished furniture from the same room. Match its camera angle (front view seen slightly from above), line weight, rust and level of detail exactly.
Furniture sprites, isolated objects, no room, no floor, no wall, no people. Same scale in every cell. The feet of the furniture in both columns of a row stand on one shared horizontal line. Each subject is at most 400 pixels wide in a 512 pixel cell, and nothing touches or crosses a cell border.
Perfectly flat solid pure green #00FF00 background with no shading, also in the gaps between table legs. No green on the subject.
Teal is allowed only on the glowing chamber in cell 4 and on one tiny indicator lamp in cell 3; all other light is warm amber. No violet. No readable screens, screens are dark or show one simple line.
Aspect ratio 1:1.
SUBJECT: a homemade analyzer that looks inside unknown sealed objects, in 4 upgrade stages. All four stages are clearly different in silhouette.
1. not built yet: a bare steel workbench with a lump of parts hidden under a dirty canvas sheet tied with rope, loose cables hanging off the edge.
2. a crude scanner built from junk: a ring made from a washing machine drum and copper wire, a small tray in front, a car battery, an old meter box, taped cables.
3. a medical-like scanner: a worn off-white ring scanner with a sliding tray, an old CRT monitor and a control box beside it on a steel bench.
4. an advanced analyzer: a tall glass chamber filled with soft teal light holding a small dark object, a jointed robot arm beside it, stacked measuring devices, thick tidy cables.
```

確かめるところ：2列2行で4つ。1つ目は布をかぶった組み立て前の台。青緑の光は4つ目の容器だけ。足元の高さがそろい、机の脚のすき間も緑。

### 2. HB-STV　調理コンロ（4段階）

添付：`ST-00`、`HB-STV-DRAFT`、`HB-BNC`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference. Take only the style from it, not its subject.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Leave a clear margin at the bottom right corner of the image.
The second attached image is a rough placeholder that shows only the idea and the size of each stage. Redraw everything from scratch in the finished style. Do not copy its flat shapes.
The third attached image is finished furniture from the same room. Match its camera angle (front view seen slightly from above), line weight, rust and level of detail exactly.
Furniture sprites, isolated objects, no room, no floor, no wall, no people. Same scale in every cell. The feet of the furniture in both columns of a row stand on one shared horizontal line. Each subject is at most 400 pixels wide in a 512 pixel cell, and nothing touches or crosses a cell border.
Perfectly flat solid pure green #00FF00 background with no shading, also in the gaps between table legs. No green on the subject.
No teal or violet anywhere. Flames are small and amber. No steam, no smoke.
Aspect ratio 1:1.
SUBJECT: a cooking corner in a scavenger's container home, in 4 upgrade stages. All four stages are clearly different in silhouette.
1. a small portable cassette gas burner with one dented pot on it, standing on a low wooden crate table about half as wide as the others.
2. a two-burner camping stove with a pot and a frying pan on a scrap wood table, an oil can and a few empty cans beside it.
3. a small salvaged kitchen unit: metal cabinet with oven door, two burners, copper pot and kettle, a shelf of jars underneath.
4. a well-equipped kitchen: wide steel range with three burners, hood above with hanging ladles and pans, drawers, spice rack, cutting board with a knife.
```

確かめるところ：2列2行で4つ。1つ目だけ小さい台。湯気や煙が描かれていない。足元の高さがそろい、机の脚のすき間も緑。

### 3. IC-ITM-04　未鑑定品とアーティファクト（16種）

添付：`ST-00`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference. Take only the style from it, not its subject.
A sprite sheet of exactly 16 cells arranged 4 columns by 4 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Leave a clear margin at the bottom right corner of the image.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Teal and violet are allowed, but only on crystal and unknown matter; everything else stays muted.
Aspect ratio 1:1.
SUBJECT: 16 separate item icons, one per cell, seen slightly from above, large and centered, in this order: 1. small object wrapped in dirty cloth; 2. object in a taped plastic box; 3. object in a padded metal case; 4. object in a sealed lead container; 5. object in a cracked containment capsule with teal light color; 6. compass with a crystal needle; 7. plain candle with teal flame; 8. small bronze bell with no clapper; 9. dark cube with shifting facets; 10. hand mirror with rippled surface; 11. key with a blurred, undefined tip; 12. egg-shaped stone with fine cracks; 13. hourglass with sand resting on one side; 14. hollow mask seen from inside; 15. cassette tape with crystal reels; 16. violet seed with fine geometric lines.
```

確かめるところ：4列4行で16個。いま使うのは1〜3番（布の包み、テープの箱、金属ケース）。残りは先の地域で使う。
