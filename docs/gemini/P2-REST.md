# Geminiに渡すもの：エリア1の残りと拠点（7枚）

- 頼む時期：いつでも頼める。エリア2と同じ時期でよい。
- **1回に1枚、1枚ごとに新しい会話**で頼む。「添付」の画像を、書いてある順に付けてから、枠の中の英文をすべて貼る。
- 比率を選べるときは「比率」に合わせ、大きいサイズを選べるなら選ぶ。
- 背景消しや縮小はしない。元の画質のまま、名前を `ID.png` にしてClaudeに渡す。
- 上から順に頼む。途中まででも、届いた分から組み込める。

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 | 背景 |
| :-: | :-: | :--- | :--- | :--- | :-- | :-- |
| ☐ | 1 | `W-HG-2` | 改修拳銃 | ① `ST-00` ② `W-SG-1` | 16:9 | 緑一色 |
| ☐ | 2 | `NP-OPR` | オペレーター（無線の相棒） | ① `ST-00` ② `NP-SIS` | 1:1 | 緑一色 |
| ☐ | 3 | `HB-GDS` | 部屋に置く小物（12種） | ① `ST-00` ② `HB-BNC` | 4:3 | ピンク一色 |
| ☐ | 4 | `HB-OUT` | 拠点の外の景色 | `ST-00` | 21:9 | 全面を描く |
| ☐ | 5 | `BG-R1-IN` | エリア1の屋内 | ① `ST-00` ② `BG-R1-FAR` | 21:9 | 全面を描く |
| ☐ | 6 | `UI-02` | 力と状態の印（16種） | `UI-01` | 1:1 | 緑一色 |
| ☐ | 7 | `FX-03` | 爆発 | ① `ST-00` ② `FX-02` | 16:9 | 黒一色 |

## 貼り付ける文

### 1. W-HG-2　改修拳銃

添付：`ST-00`、`W-SG-1`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished weapon from the same game. Match its view, size in the frame, line weight and level of detail. Do not copy its shape.
One weapon only, simple bold silhouette that stays readable when shrunk to 40 pixels wide, thick barrel, strict side view, muzzle pointing right, horizontal, whole weapon visible and centered. No hands, no arms, no person.
FINE DETAIL: use very small pixels, so that the weapon is about 300 pixels long. Clearly show screws, welds, seams, tape, scratches and worn edges.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: practical custom pistol, machined slide, compact sight, worn finish.
```

確かめるところ：銃が1丁だけ、銃口が右。手や腕がない。文字がない。はしが切れていない。

### 2. NP-OPR　オペレーター（無線の相棒）

添付：`ST-00`、`NP-SIS`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished portrait sheet from the same game. Match its framing, head size, line weight and level of detail. Draw a completely different person.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Character portrait sheet: the same person in every cell, waist up, turned slightly to the right, same scale. Cell 1 neutral, cell 2 smiling, cell 3 displeased and wary, cell 4 as described below.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 1:1.
SUBJECT: young adult radio operator with large headphones, messy hair, tired friendly eyes, oversized jacket; cell 4 serious, hand on the headset.
```

確かめるところ：4コマとも同じ人。1ふつう・2笑み・3警戒・4真剣。腰から上だけ。

### 3. HB-GDS　部屋に置く小物（12種）

添付：`ST-00`、`HB-BNC`　／　比率：4:3

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished sheet from the same game. Match its layout, object size, line weight and level of detail. Do not copy its objects.
A sprite sheet of exactly 12 cells arranged 4 columns by 3 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strict flat side view, one separate object per cell in the listed order. No room, no floor, no people.
Perfectly flat solid pure magenta #FF00FF background with no shading. No magenta on the subject.
No teal or violet anywhere.
Aspect ratio 4:3.
SUBJECT: potted plant; coffee maker; record player; floor lamp; wall clock without numbers; poster of a landscape; string lights; cat-shaped cushion; bookshelf; electric fan; tea kettle; framed photo with a faded image.
```

確かめるところ：4列3行で12個ある。文字や数字がない。背景がピンク一色。

### 4. HB-OUT　拠点の外の景色

添付：`ST-00`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: slum of stacked containers at the foot of a colossal wall at dusk, small warm windows, laundry, steam.
```

確かめるところ：全面が描かれている。文字がない。

### 5. BG-R1-IN　エリア1の屋内

添付：`ST-00`、`BG-R1-FAR`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished background layer from the same game. Match its scale, horizon height, haze and low contrast. Do not copy its buildings.
Wide side-scrolling game background layer. Seamlessly tileable horizontally: the left and right edges must match. Pale, hazy, desaturated, low contrast, no vivid orange or brown, so that a rust-brown character in front stands out. No people, no animals.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: dim apartment corridor interior, rows of doors, mailboxes, peeling paint.
```

確かめるところ：左右のはしがつながる。人がいない。

### 6. UI-02　力と状態の印（16種）

添付：`UI-01`　／　比率：1:1

```text
Flat pixel-art pictograms for a game HUD. Solid pure white, bold thick shapes, no shading, no outline, consistent line weight. Match the line weight and size of the attached icons.
A sprite sheet of exactly 16 cells arranged 4 columns by 4 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Aspect ratio 1:1.
SUBJECT: 16 bold flat white pictograms, one per cell: grappling hook; bomb; double upward arrow; sliding figure; gas mask; radiation trefoil; flame; poison droplet with bubbles; crystal; heart; shield; wrench; magnifier over cube; padlock; crossed-out circle; skull.
```

確かめるところ：4列4行で16個ある。白一色の太い絵。背景が緑一色。

### 7. FX-03　爆発

添付：`ST-00`、`FX-02`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Darker-hue outlines, never pure black outlines.
Effects only: no characters, no weapons, no objects. No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished effect sheet from the same game. Match its cell layout and pixel size.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Pure solid black #000000 background. The effect itself is bright.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: 8-frame explosion sequence from flash to fading embers.
```

確かめるところ：8コマで、だんだん消える。背景が黒一色。
