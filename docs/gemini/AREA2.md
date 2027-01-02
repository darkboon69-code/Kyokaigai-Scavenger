# Geminiに渡すもの：エリア2「枯れた運河・旧給水区」（18枚）

- 頼む時期：**いま頼む分**。
- **1回に1枚、1枚ごとに新しい会話**で頼む。「添付」の画像を、書いてある順に付けてから、枠の中の英文をすべて貼る。
- 比率を選べるときは「比率」に合わせ、大きいサイズを選べるなら選ぶ。
- 背景消しや縮小はしない。元の画質のまま、名前を `ID.png` にしてClaudeに渡す。
- 上から順に頼む。途中まででも、届いた分から組み込める。

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 | 背景 |
| :-: | :-: | :--- | :--- | :--- | :-- | :-- |
| ✅ | 1 | `EN-R2-01` | ドロハミ（浅瀬に潜む敵） | ① `ST-00` ② `EN-R1-01` | 16:9 | 緑一色 |
| ✅ | 2 | `EN-R2-02` | ドロツツキ（食べられる鳥） | ① `ST-00` ② `EN-R1-01` | 16:9 | 緑一色 |
| ✅ | 3 | `EN-R2-03` | ミズアカリ（光る水生虫） | ① `ST-00` ② `EN-R1-01` | 16:9 | 緑一色 |
| ✅ | 4 | `BG-R2-FAR` | 背景：遠景 | ① `ST-00` ② `BG-R1-FAR` | 21:9 | 全面を描く |
| ✅ | 5 | `BG-R2-MID` | 背景：中景 | ① `ST-00` ② `BG-R1-MID` | 21:9 | 緑一色 |
| ✅ | 6 | `BG-R2-NEAR` | 背景：近景 | ① `ST-00` ② `BG-R1-NEAR` | 21:9 | 緑一色 |
| ✅ | 7 | `BG-R2-IN` | 背景：屋内 | ① `ST-00` ② `BG-R1-FAR` | 21:9 | 全面を描く |
| ✅ | 8 | `TL-R2-GND` | 地面の中身 | ① `ST-00` ② `TL-R1-GND` | 1:1 | 全面を描く |
| ✅ | 9 | `TL-R2-WAL` | 奥の壁 | ① `ST-00` ② `TL-R1-WAL` | 1:1 | 全面を描く |
| ✅ | 10 | `TL-R2-EDG` | 床のふちと足場 | ① `ST-00` ② `TL-R1-EDG` | 16:9 | ピンク一色 |
| ✅ | 11 | `TL-R2-PRP` | 小物（12種） | ① `ST-00` ② `TL-R1-PRP` | 4:3 | ピンク一色 |
| ✅ | 12 | `W-AR-1` | 寄せ集め小銃 | ① `ST-00` ② `W-SG-1` | 16:9 | 緑一色 |
| ✅ | 13 | `PL-A2-PRT` | 軽装タクティカルの肩当てと膝当て | ① `ST-00` ② `PL-A1-PRT` | 16:9 | 緑一色 |
| ✅ | 14 | `IC-ITM-02` | エリア2・3の品（16種） | ① `ST-00` ② `IC-ITM-01` | 1:1 | 緑一色 |
| ✅ | 15 | `IC-ITM-09` | 採れる物・食べ物（16種） | ① `ST-00` ② `IC-ITM-01` | 1:1 | 緑一色 |
| ✅ | 16 | `TL-CM-02` | 仕掛け（12種） | ① `ST-00` ② `TL-CM-01` | 4:3 | ピンク一色 |
| ✅ | 17 | `IC-AMM-02` | 弾と図面のアイコン（4種） | ① `ST-00` ② `IC-ITM-01` | 1:1 | 緑一色 |
| ✅ | 18 | `NP-BRK` | 闇ブローカー | ① `ST-00` ② `NP-SIS` | 1:1 | 緑一色 |

## 貼り付ける文

### 1. EN-R2-01　ドロハミ（浅瀬に潜む敵）

添付：`ST-00`、`EN-R1-01`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished enemy sheet from the same game. Match its cell layout, scale inside the cell, line weight and level of detail. Do not copy its subject.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strict side view facing right. Same character, same scale and same ground line in every cell. Draw the subject large, without touching the cell edges.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: a heavy flat-headed amphibious ambush predator about as long as a large dog, like a giant mudskipper mixed with a catfish: wide mouth, small high-set eyes, thick front limbs, wet dark brown mottled skin with dried mud. Plausible wild animal, not a monster, no blood. Cell 1 lying low, cell 2 lying low breathing, cells 3-6 crawling cycle with the front limbs, cell 7 body pulled back with the mouth closed before a lunge, cell 8 lunging forward with the mouth wide open.
```

確かめるところ：4列2行で8コマ。全部右向きの真横。全コマで大きさと足元の高さがそろっている。犬と同じくらいの大きさの、低く平たい体。怪物でなく、いそうな動物に見える。水やしぶきが描かれていない。背景が緑一色。

### 2. EN-R2-02　ドロツツキ（食べられる鳥）

添付：`ST-00`、`EN-R1-01`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished enemy sheet from the same game. Match its cell layout, scale inside the cell, line weight and level of detail. Do not copy its subject.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strict side view facing right. Same character, same scale and same ground line in every cell. Draw the subject large, without touching the cell edges.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: a plump flightless ground bird, knee high, gray-brown feathers, short strong shovel-like beak, long sturdy legs with mud on them, calm round eye. Plausible wild bird. Cell 1 standing, cell 2 pecking at the ground, cells 3-6 walking cycle, cell 7 head raised in alarm, cell 8 running away to the right at full speed, neck stretched.
```

確かめるところ：4列2行で8コマ。全部右向きの真横。全コマで大きさと足元の高さがそろっている。丸い体の鳥で、武器になる爪がない。8コマ目は走って逃げる姿。背景が緑一色。

### 3. EN-R2-03　ミズアカリ（光る水生虫）

添付：`ST-00`、`EN-R1-01`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished enemy sheet from the same game. Match its cell layout, scale inside the cell, line weight and level of detail. Do not copy its subject.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strict side view facing right. Same character, same scale and same ground line in every cell. Draw the subject large, without touching the cell edges.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Teal and violet are allowed, but only where the subject mentions them; everything else stays muted.
Aspect ratio 16:9.
SUBJECT: a tiny long-legged water insect like a water strider with a small bright teal bead on its back. Draw one single insect very large in each cell. Cells 1-4 standing on the water with the legs shifting slightly and the bead going from dim to bright, cells 5-6 gliding, cells 7-8 hopping away. Do not draw any water.
```

確かめるところ：4列2行で8コマ。全部右向きの真横。全コマで大きさと足元の高さがそろっている。1コマに1匹だけ。光る粒のほかは地味な茶色。背景が緑一色。

### 4. BG-R2-FAR　背景：遠景

添付：`ST-00`、`BG-R1-FAR`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished background layer from the same game. Match its scale, horizon height, haze and low contrast. Do not copy its buildings.
Wide side-scrolling game background layer. Seamlessly tileable horizontally: the left and right edges must match. Pale, hazy, desaturated, low contrast, no vivid orange or brown, so that a rust-brown character in front stands out. No people, no animals.
Slightly cool, damp gray tones.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: a dry concrete canal running toward the horizon, water towers and a low purification plant, the second colossal containment wall far behind in pale haze.
```

確かめるところ：左右のはしがつながる。人や生き物がいない。淡い灰色寄りで、手前の人物より目立たない。全面が描かれている。

### 5. BG-R2-MID　背景：中景

添付：`ST-00`、`BG-R1-MID`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished background layer from the same game. Match its scale, horizon height, haze and low contrast. Do not copy its buildings.
Wide side-scrolling game background layer. Seamlessly tileable horizontally: the left and right edges must match. Pale, hazy, desaturated, low contrast, no vivid orange or brown, so that a rust-brown character in front stands out. No people, no animals.
Slightly cool, damp gray tones.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Everything above and between the structures is background color.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: row of water treatment buildings, round settling tanks with railings, tall water towers on legs, pipe bridges.
```

確かめるところ：左右のはしがつながる。人や生き物がいない。淡い灰色寄りで、手前の人物より目立たない。建物の上とすき間が緑一色。

### 6. BG-R2-NEAR　背景：近景

添付：`ST-00`、`BG-R1-NEAR`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished background layer from the same game. Match its scale, horizon height, haze and low contrast. Do not copy its buildings.
Wide side-scrolling game background layer. Seamlessly tileable horizontally: the left and right edges must match. Pale, hazy, desaturated, low contrast, no vivid orange or brown, so that a rust-brown character in front stands out. No people, no animals.
Slightly cool, damp gray tones.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Everything above and between the structures is background color.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: canal railings, tall dry reeds, thick broken water pipes, small sluice gates, lower half only.
```

確かめるところ：左右のはしがつながる。人や生き物がいない。淡い灰色寄りで、手前の人物より目立たない。建物の上とすき間が緑一色。

### 7. BG-R2-IN　背景：屋内

添付：`ST-00`、`BG-R1-FAR`　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished background layer from the same game. Match its scale, horizon height, haze and low contrast. Do not copy its buildings.
Wide side-scrolling game background layer. Seamlessly tileable horizontally: the left and right edges must match. Pale, hazy, desaturated, low contrast, no vivid orange or brown, so that a rust-brown character in front stands out. No people, no animals.
Slightly cool, damp gray tones.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 21:9.
SUBJECT: interior of an old water filtration hall, rows of stopped pumps and tall pipes, dirty windows, dim daylight.
```

確かめるところ：左右のはしがつながる。人や生き物がいない。淡い灰色寄りで、手前の人物より目立たない。全面が描かれている。

### 8. TL-R2-GND　地面の中身

添付：`ST-00`、`TL-R1-GND`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished texture from the same game. Match its scale, flatness and contrast. Do not copy its material.
Desaturated grayish tones, no vivid orange or brown. Seamlessly tileable texture in all four directions, flat front view, even lighting, no single eye-catching feature.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 1:1.
SUBJECT: concrete blocks packed with river stones and dried cracked mud, a few rusty pipe ends.
```

確かめるところ：上下左右がつながる。目立つ物が1つもない。文字がない。

### 9. TL-R2-WAL　奥の壁

添付：`ST-00`、`TL-R1-WAL`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished texture from the same game. Match its scale, flatness and contrast. Do not copy its material.
Desaturated grayish tones, no vivid orange or brown. Seamlessly tileable texture in all four directions, flat front view, even lighting, no single eye-catching feature.
Fill the whole image; no empty background.
No teal or violet anywhere.
Aspect ratio 1:1.
SUBJECT: dark damp concrete wall with faint water stains and thin pipes, low contrast.
```

確かめるところ：上下左右がつながる。暗めで、明暗の差が小さい。文字がない。

### 10. TL-R2-EDG　床のふちと足場

添付：`ST-00`、`TL-R1-EDG`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished parts sheet from the same game. Keep exactly the same layout, part sizes and connection heights, but redraw every part in the new material.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strict flat side view level parts. Cell 1 left end of a floor edge, cells 2-3 two variations of the floor middle, cell 4 right end of the floor edge, cell 5 left end of a thin platform, cell 6 thin platform middle, cell 7 right end of the thin platform, cell 8 one ladder segment. Neighbouring parts must connect.
Perfectly flat solid pure magenta #FF00FF background with no shading. No magenta on the subject.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: wet concrete canal edges with a little dry moss, grated pipe-bridge platform with thin railings, rusty service ladder.
```

確かめるところ：4列2行で、順番が見本と同じ。上の4つは床のふち、下は薄い足場3つとはしご。真横から見た形。背景がピンク一色。

### 11. TL-R2-PRP　小物（12種）

添付：`ST-00`、`TL-R1-PRP`　／　比率：4:3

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
SUBJECT: large sluice hand wheel on a stand; round pressure gauge panel without numbers; stopped water pump; thick curved pipe section; life ring on a post; small overturned rowboat; stack of sandbags; clump of tall dry reeds; wooden crate of filter cartridges; chlorine gas cylinder rack; worn office desk with papers; enamel drinking cup on a water tap post.
```

確かめるところ：4列3行で12個ある。順番が文のとおり。文字がない。背景がピンク一色。

### 12. W-AR-1　寄せ集め小銃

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
SUBJECT: improvised automatic rifle of mismatched parts, bent magazine.
```

確かめるところ：銃が1丁だけ、銃口が右。手や腕がない。文字がない。はしが切れていない。

### 13. PL-A2-PRT　軽装タクティカルの肩当てと膝当て

添付：`ST-00`、`PL-A1-PRT`　／　比率：16:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image shows finished parts for another suit. Keep the same layout, size, position and facing of the two objects, but draw the new design described below.
A sprite sheet of exactly 2 cells arranged 2 columns by 1 row, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Strong light and dark shapes that stay readable when the picture is shrunk to 40 pixels. Do not draw a character.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 16:9.
SUBJECT: two light pieces of gear sewn from old military fabric and animal hide. Left cell, shoulder pad: seen from the side, upright, a padded olive canvas cap, one dark brown mottled leather plate over it, heavy stitching, one small buckle. Right cell, knee pad: seen from slightly in front, upright, facing a little to the right, a rounded hard black-gray rubber cup on olive canvas padding, two woven straps going around the back.
```

確かめるところ：左に肩当て、右に膝当てが、1つずつある。大きさと位置が見本とだいたい同じ。体や服、人が描かれていない。背景が緑一色。

### 14. IC-ITM-02　エリア2・3の品（16種）

添付：`ST-00`、`IC-ITM-01`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished icon sheet from the same game. Match its icon size, angle, line weight and level of detail. Do not copy its items.
A sprite sheet of exactly 16 cells arranged 4 columns by 4 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
No teal or violet anywhere.
Aspect ratio 1:1.
SUBJECT: 16 separate item icons, one per cell, seen slightly from above, large and centered, in this order: 1. brass water pressure gauge with a blank dial; 2. brass pipe valve with a small handle; 3. small electric water pump; 4. cylindrical water filter cartridge; 5. coiled thick rubber hose with metal ends; 6. old handheld meter reader with a dark blank screen; 7. small plastic jar of white tablets with a blank label; 8. bent metal impeller wheel; 9. small servo motor with a gear; 10. steel ball bearing ring; 11. light aluminum frame tube with brackets; 12. orange-gray cargo strap with a ratchet buckle; 13. handheld barcode scanner gun, no text; 14. boxy rechargeable battery pack with a handle; 15. small unopened cardboard parcel tied with string, blank label; 16. bundle of thick heat-resistant cable.
```

確かめるところ：4列4行で16個ある。順番が表のとおり。文字や数字がない。となりの絵とくっついていない。

### 15. IC-ITM-09　採れる物・食べ物（16種）

添付：`ST-00`、`IC-ITM-01`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished icon sheet from the same game. Match its icon size, angle, line weight and level of detail. Do not copy its items.
A sprite sheet of exactly 16 cells arranged 4 columns by 4 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Teal and violet are allowed, but only where the subject mentions them; everything else stays muted.
Aspect ratio 1:1.
SUBJECT: 16 separate item icons, one per cell, seen slightly from above, large and centered, in this order: 1. raw bird thigh wrapped in a broad leaf; 2. small plain silver river fish; 3. clear water in a canvas water bag; 4. glass jar with three tiny glowing teal water insects; 5. folded dark leathery hide with mud-brown mottling; 6. bundle of pale reed shoots; 7. handful of soft yellow-brown moss; 8. three brown freshwater clams; 9. spool of pale gray spider-like silk; 10. long curved dark insect leg spine; 11. knobbly reddish-brown edible root; 12. small bunch of dark red berries; 13. small dried branching tube like a bird's voice organ; 14. pile of overlapping metallic gray beetle shells; 15. folded translucent milky film with faint violet edges; 16. tuft of pale floating seed fluff tied with thread.
```

確かめるところ：4列4行で16個ある。順番が表のとおり。文字や数字がない。となりの絵とくっついていない。

### 16. TL-CM-02　仕掛け（12種）

添付：`ST-00`、`TL-CM-01`　／　比率：4:3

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
SUBJECT: cracked wall section intact; the same wall section broken open; round steel anchor ring on a bracket; low narrow duct opening with a bent grille; wall vent leaking faint yellow gas; sluice gate closed; sluice gate raised open; electrical breaker box with lever down; the same breaker box with lever up and a small amber lamp; metal blueprint case; torn cloth wind sock on a pole; small workbench lamp on a tripod.
```

確かめるところ：4列3行で12個ある。順番が文のとおり。1と2、6と7、8と9が、同じ物の前と後に見える。文字がない。背景がピンク一色。

### 17. IC-AMM-02　弾と図面のアイコン（4種）

添付：`ST-00`、`IC-ITM-01`　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood. Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders, no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the first attached image. Take only the style from it, not its subject.
The second attached image is a finished icon sheet from the same game. Match its icon size, angle, line weight and level of detail. Do not copy its items.
A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each. Read cells left to right, top to bottom. Nothing touches or crosses a cell border. Leave a clear margin at the bottom right corner of the image.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
Teal and violet are allowed, but only where the subject mentions them; everything else stays muted.
Aspect ratio 1:1.
SUBJECT: 4 separate item icons, one per cell, seen slightly from above, large and centered: 1. three long brass rifle cartridges standing side by side; 2. one very long heavy sniper cartridge lying diagonally; 3. one short cylindrical glass-and-metal power cell with an amber band; 4. a rolled old blueprint tied with a violet thread, a faint geometric seal pressed in dark wax.
```

確かめるところ：2列2行で4つある。1が小銃の弾、2が長い弾、3が電池、4が巻いた図面。文字がない。

### 18. NP-BRK　闇ブローカー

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
SUBJECT: slender black-market broker in an immaculate old suit and half mask, gloves, polite; cell 4 examining something with a loupe.
```

確かめるところ：4コマとも同じ人。1ふつう・2笑み・3警戒・4ルーペで見る。腰から上だけ。
