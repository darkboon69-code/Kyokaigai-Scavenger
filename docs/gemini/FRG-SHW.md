# Geminiに渡すもの：冷蔵庫とシャワー（2枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☐ | 1 | `HB-FRG` | 冷蔵庫4段階 | ① `ST-00` ② `HB-FRG-DRAFT` ③ `HB-BNC` | 1:1 |
| ☐ | 2 | `HB-SHW` | シャワー4段階 | ① `ST-00` ② `HB-SHW-DRAFT` ③ `HB-BNC` | 1:1 |

- 1枚ごとに**新しい会話**で頼む。大きいサイズを選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `HB-FRG.png`、`HB-SHW.png`。
- 受け取るまで、ゲームには下書きの絵（`assets-raw/draft/`、`tools/draft_hub.py` が作る）が入っている。

## 貼り付ける文

### 1. HB-FRG　冷蔵庫（4段階）

添付：`ST-00`、`HB-FRG-DRAFT`、`HB-BNC`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference. Take only the style from it, not its subject.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Leave a clear margin at the bottom right corner of the image.
The second attached image is a rough placeholder that shows only the idea and the size of each stage. Redraw everything from scratch in the finished style. Do not copy its flat shapes.
The third attached image is finished furniture from the same room. Match its camera angle (front view seen slightly from above), line weight, rust and level of detail exactly.
Furniture sprites, isolated objects, no room, no floor, no wall, no people. Same scale in every cell. The feet of the furniture in both columns of a row stand on one shared horizontal line. Each subject is at most 400 pixels wide in a 512 pixel cell, and nothing touches or crosses a cell border.
Perfectly flat solid pure green #00FF00 background with no shading, also in every open gap inside a frame. No green on the subject.
No teal or violet anywhere. Doors stay closed in every cell. No frost, no steam, no light spilling out. No letters or numbers on notes, magnets or labels.
Aspect ratio 1:1.
SUBJECT: a food cooler in a scavenger's container home, in 4 upgrade stages. All four stages are clearly different in silhouette.
1. no fridge yet: a dirty foam cooler box strapped shut with brown tape, sitting on two stacked wooden pallets, knee high.
2. a dented mini fridge, waist high, yellowed cream enamel, one door with a short handle, rust along the bottom edge, a small lidded pot on top.
3. an old two-door household fridge, head high, faded gray-beige enamel, small freezer door above and large door below, a few blank paper notes held by magnets, a wooden box on top.
4. a large clean fridge, head high and about twice as wide as it is deep, off-white, two tall doors above and one wide drawer below, long metal handles, a tiny dark panel with one amber lamp.
```

確かめるところ：2列2行で4つ。高さが、ひざ・腰・頭・頭の順。扉は閉じている。紙のメモに文字がない。

### 2. HB-SHW　シャワー（4段階）

添付：`ST-00`、`HB-SHW-DRAFT`、`HB-BNC`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference. Take only the style from it, not its subject.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Leave a clear margin at the bottom right corner of the image.
The second attached image is a rough placeholder that shows only the idea and the size of each stage. Redraw everything from scratch in the finished style. Do not copy its flat shapes.
The third attached image is finished furniture from the same room. Match its camera angle (front view seen slightly from above), line weight, rust and level of detail exactly.
Furniture sprites, isolated objects, no room, no floor, no wall, no people. Same scale in every cell. The feet of the furniture in both columns of a row stand on one shared horizontal line. Each subject is at most 400 pixels wide in a 512 pixel cell, and nothing touches or crosses a cell border.
Perfectly flat solid pure green #00FF00 background with no shading, also in every open gap inside a frame. No green on the subject.
No teal or violet anywhere. No running water, no steam, no puddle. Dry metal and cloth only. No person inside.
Aspect ratio 1:1.
SUBJECT: a shower in a scavenger's container home, in 4 upgrade stages. All four stages are clearly different in silhouette.
1. no real shower yet: a metal bucket on top of a crude head-high wooden frame, a short rubber hose with a tin shower head hanging from it, a wooden pallet to stand on. The frame is open, flat green shows through it.
2. a curtain shower: a pipe frame with a shallow metal tray, a patched ochre cloth curtain drawn halfway, a dark sheet-metal back wall and a shower head visible in the open half.
3. a salvaged metal shower booth: a riveted gray steel cabin with a half-open sliding panel, a dark inside, a copper pipe, a red round valve, rust near the floor.
4. a clean shower booth: off-white cabin with small beige wall tiles inside, a frosted glass sliding door half open, and a tall cylindrical water heater with one amber lamp standing close beside it, joined by a copper pipe.
```

確かめるところ：2列2行で4つ。水や湯気が描かれていない。1つ目は木の枠のすき間も緑。4つ目は湯沸かしがとなりに付いている。
