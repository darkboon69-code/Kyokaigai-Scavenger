# Geminiに渡すもの：エリア3のボス「カエリビト」（6枚）

タナヌシに代わるボス。未知エリア（エリア6相当）から**異物**を持ち帰り、体を作り変えられたスカベンジャー。人の形をしているが、考え方も動きも獣に近い。設計は [エリア設計図](../06_AREA_BLUEPRINT.md) §4.2。「カエリビト」は仮の名前。

**6枚とも受領し、v0.44.0 でゲームに組み込み済み。** 見本（`BO-R3-REF`）はゲームには入れず、原画として残す。

スマホで渡すときは、文のコピーと見本の保存ができるページ「Geminiに渡すもの」を使う。

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ✅ | 1 | `BO-R3-REF` | ボスの姿（見本） | ① `EN-R1-03`（敵対スカベンジャー） ② `ST-00`（画風の見本） | 16:9 |
| ✅ | 2 | `BO-R3-MOV` | 動き（待機・四つ足の走り・高速移動） | ① `RETURNER-MOV`（動きの姿勢の見本） ② `BO-R3-REF`（1でできた絵） | 16:9 |
| ✅ | 3 | `BO-R3-ATK` | 攻撃（射撃・爪・跳びかかり・膝をつく・倒れる） | ① `RETURNER-ATK`（攻撃の姿勢の見本） ② `BO-R3-REF`（1でできた絵） | 16:9 |
| ✅ | 4 | `FX-AUR` | 異物のオーラ（体に重ねる） | ① `BO-R3-REF`（1でできた絵） | 16:9 |
| ✅ | 5 | `RL-R3` | 撃破後に見つかる遺物 | ① `ST-00`（画風の見本） | 1:1 |
| ✅ | 6 | `EV-R3` | 遺物を発見する場面（一枚絵） | ① `PL-A0-REF`（主人公） ② `RL-R3`（5でできた絵） ③ `ST-00`（画風の見本） | 21:9 |

- **必ず1から順に**頼む。2〜4は1の絵、6は5の絵を添付する。
- 1枚ごとに**新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `ID.png`。
- 添付の見本は `assets-raw/` と `docs/gemini/guide/` にある。姿勢の見本は `tools/returner_guide.py` で作る。

## 貼り付ける文

### 1. BO-R3-REF　ボスの姿（見本）

添付：① `EN-R1-03`（敵対スカベンジャー） ② `ST-00`（画風の見本）　／　比率：16:9

これが全体の見本になります。気に入る姿になるまで、ここで選び直してください。

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, slate blue). Dry, melancholic, post-apocalyptic mood. Soft ambient light from the upper left. Dark brown outlines, never pure black.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders.

Draw ONE single character, full body, strict side view facing right, standing on two legs, hunched forward like an animal ready to run. Chibi proportions with a big head, about 2.7 heads tall, heavier and wider than a normal person.
The FIRST attached image shows an ordinary scavenger from the same game. Use the same drawing style, head shape, raincoat color and pixel density, so that people can see that this boss used to be one of them. Draw only ONE character, not a sheet.
The SECOND attached image shows the mood and palette of the game. Take only the style from it.

THE CHARACTER: a human scavenger who came back from unknown land and is no longer human inside. The same kind of person as the hooded scavenger in the blue-gray raincoat, but bigger, hunched and overgrown.
- HEAD: big head under a torn slate blue-gray raincoat hood. The off-white cloth mask hangs loose and ragged. The face is lost in deep shadow. Only one pale lilac eye can be seen. No expression, no human thought.
- NEAR ARM (toward the viewer): swollen and far too long, bare from the elbow down, covered with dark plum-gray stone-like plates, ending in three thick pale lilac crystal claws.
- FAR ARM (behind the body): still an ordinary human arm with a brown work glove, holding a short sawed-off homemade pipe gun made of steel pipe, wood, wire and tape.
- BACK: a cluster of sharp violet crystals with pale lilac tips has grown out through the torn raincoat, between the shoulder blades.
- CLOTHES: shredded raincoat hem, baggy gray-brown trousers, muddy worn rubber boots, a broken bag strap.
The crystals are simply painted in bright solid colors. No blood, no wounds, no gore, no skulls, no horns, no wings, no tail.

The near claw hangs low in front, almost touching the ground. The far hand holds the gun low, pointing forward. The crystals on the back are clearly visible from the side.
The character fills about 80 percent of the image height, in the center.
Perfectly flat solid pure green #00FF00 background. No green on the character. No ground line, no shadow, no aura, no smoke, no glow.
Aspect ratio 16:9.
```

確かめるところ：人が1人だけ、右向きで全身が入っている。元は人間だと分かる（青灰色の雨具と、ちぎれた布マスク）。手前の腕が大きな爪、奥の手が短い銃、背中に紫の結晶。背景が緑一色で、オーラや煙が描かれていない。

### 2. BO-R3-MOV　動き（待機・四つ足の走り・高速移動）

添付：① `RETURNER-MOV`（動きの姿勢の見本） ② `BO-R3-REF`（1でできた絵）　／　比率：16:9

```text
Edit the FIRST attached image. It is an 8-cell pose guide for a boss enemy in a 2D side view game, 4 columns by 2 rows. The figure in it is only a rough flat placeholder.

Replace the placeholder in every cell with the finished character shown in the SECOND attached image. Copy its design, colors and level of detail exactly.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the head, body, both arms, both legs, gun and crystals from the guide. All 8 poses are different. Do not repeat a pose. Exactly two arms and two legs in every cell. The crystal claw is ALWAYS the near arm. The gun is ALWAYS in the far hand.
It moves like a wild animal, not like a soldier.

Cell 1: hunched, ready. The claw hangs low in front, the gun points down and forward.
Cell 2: the same, sinking lower while breathing.
Cell 3: running on all fours like a beast. Body curled up, both feet pulled far forward under the body.
Cell 4: pushing off the ground with both back legs, body rising forward.
Cell 5: fully stretched in the air, arms forward, legs far back. Feet do not touch the ground.
Cell 6: landing on the hands, hips high, legs still in the air.
Cell 7: a very fast dash. Body flat and low over the ground, both arms trailing BEHIND the body, gun pointing backward.
Cell 8: sudden stop. Body leaning back, claws dug into the ground in front, one leg stretched forward.

It must be the same character in all 8 cells: same size, same clothes, same crystals, same claw, same gun, same place in each cell as in the guide.
Strict side view facing right. Crisp hard-edged pixel art. Use very small pixels, so that the folds, stitches, tape, stone plates and crystal facets can be seen clearly.
Perfectly flat solid pure green #00FF00 background, also between the arms, the legs and the gun. No green on the character. No ground line, no shadow, no aura, no smoke, no glow, no motion lines, no blur, no muzzle flash, no text, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

確かめるところ：8コマの姿勢がすべて違い、見本と同じ。爪はいつも手前の腕、銃はいつも奥の手。3〜6が、獣のような四つ足の走りに見える。どのコマも同じ人物・同じ大きさ。

### 3. BO-R3-ATK　攻撃（射撃・爪・跳びかかり・膝をつく・倒れる）

添付：① `RETURNER-ATK`（攻撃の姿勢の見本） ② `BO-R3-REF`（1でできた絵）　／　比率：16:9

```text
Edit the FIRST attached image. It is an 8-cell pose guide for a boss enemy in a 2D side view game, 4 columns by 2 rows. The figure in it is only a rough flat placeholder.

Replace the placeholder in every cell with the finished character shown in the SECOND attached image. Copy its design, colors and level of detail exactly.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the head, body, both arms, both legs, gun and crystals from the guide. All 8 poses are different. Do not repeat a pose. Exactly two arms and two legs in every cell. The crystal claw is ALWAYS the near arm. The gun is ALWAYS in the far hand.
It moves like a wild animal, not like a soldier.

Cell 1: aiming the gun with one hand, arm straight forward, gun exactly horizontal. The claw rests on the ground.
Cell 2: recoil just after the shot. Upper body pushed back, gun tipped up. NO muzzle flash and NO smoke.
Cell 3: winding up. Body upright, the crystal claw raised high BEHIND the head, gun hanging down.
Cell 4: the end of the slash. Body thrown forward, the claw stretched far out in front.
Cell 5: leaping through the air, the claw raised above the head, feet off the ground.
Cell 6: slamming the claw down on the ground in front, body low.
Cell 7: exhausted, down on both knees, head hanging low. The crystals on the back point up and are fully exposed and bigger and brighter than in the other cells.
Cell 8: defeated, lying face down, flat on the ground. The crystals are dull gray and cracked. The eye is dark.

It must be the same character in all 8 cells: same size, same clothes, same crystals, same claw, same gun, same place in each cell as in the guide.
Strict side view facing right. Crisp hard-edged pixel art. Use very small pixels, so that the folds, stitches, tape, stone plates and crystal facets can be seen clearly.
Perfectly flat solid pure green #00FF00 background, also between the arms, the legs and the gun. No green on the character. No ground line, no shadow, no aura, no smoke, no glow, no motion lines, no blur, no muzzle flash, no text, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

確かめるところ：8コマの姿勢がすべて違い、見本と同じ。1の銃が水平で、2に火や煙がない。7で、背中の結晶がはっきり見える（ここが弱点になる）。8で、結晶が灰色になり、目の光が消えている。

### 4. FX-AUR　異物のオーラ（体に重ねる）

添付：① `BO-R3-REF`（1でできた絵）　／　比率：16:9

この絵だけ背景が黒です。ゲームでは明るい所だけを体に重ねます。

```text
High-detail 2D pixel art effect sprite sheet for a dark 2D game.
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one effect per cell, generous empty margin around each. Nothing crosses into the next cell.
The attached image only shows who the effect will be placed on. Use its violet color. DO NOT draw the character, a body, a face or hands in any cell.

TOP ROW, cells 1 to 4: four frames of a loop. An eerie aura that will be placed behind a person: thin ragged wisps rising like cold smoke and slow flames, violet and deep purple with a few thin teal threads and tiny floating specks. About as tall as the cell. The middle is mostly empty and dark, the wisps are at the outer edge. All four frames have the same size and the same position, only the wisps change.
BOTTOM ROW: cell 5: a long low horizontal streak, a violet afterimage of something that dashed to the right, fading to the left. Cell 6: one curved claw slash, three parallel arcs, pale lilac with violet edges. Cell 7: a round burst of violet shards and smoke, seen from the side. Cell 8: a ring of faint violet waves spreading along the ground, flat and wide.

Crisp hard-edged pixels, no photo look, no lens flare. No text, no numbers, no grid lines.
Pure solid black #000000 background. Only the effect is bright.
Aspect ratio 16:9.
```

確かめるところ：8コマで、どのコマにも人の体が描かれていない。上の4コマが、同じ大きさの揺らめきになっている。下の段が左から、残像・爪の跡・はじける破片・広がる波。背景が黒一色。

### 5. RL-R3　撃破後に見つかる遺物

添付：① `ST-00`（画風の見本）　／　比率：1:1

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, slate blue). Dry, melancholic, post-apocalyptic mood. Soft ambient light from the upper left. Dark brown outlines, never pure black.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders.
Match the art style and pixel density of the attached image. Take only the style from it, not its subject.

Draw ONE single object, seen straight from the front, filling about 70 percent of the image: a relic from unknown land. Nobody knows what it is, and it feels wrong to look at.
SHAPE: about the size of a human head. A heavy, seamless body of dark gray-violet stone that looks folded, like thick cloth that turned to stone in the middle of a movement. The folds wrap around an empty hollow in the center. Inside the hollow is a deep black space with a few tiny pale dots at different depths, as if the hollow were much deeper than the object itself. Thin violet crystal veins with pale lilac edges run along the folds. The bottom does not touch anything, it has no stand.
It is NOT a machine, NOT a weapon, NOT jewelry, NOT a skull, NOT an eye and NOT an egg. No symbols, no writing, no screws, no buttons.
The crystal veins are simply painted in bright solid colors.
Perfectly flat solid pure green #00FF00 background. No green and no teal on the object. No shadow, no glow, no smoke, no hands.
Aspect ratio 1:1.
```

確かめるところ：物が1つだけで、機械や宝石に見えない。真ん中のくぼみが黒く、奥に小さな点がある。文字や記号がない。背景が緑一色。

### 6. EV-R3　遺物を発見する場面（一枚絵）

添付：① `PL-A0-REF`（主人公） ② `RL-R3`（5でできた絵） ③ `ST-00`（画風の見本）　／　比率：21:9

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels, dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray, faded olive, slate blue). Dry, melancholic, post-apocalyptic mood. Soft ambient light from the upper left. Dark brown outlines, never pure black.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders.

Draw ONE wide scene for a story moment in a game. Full picture with background.
The FIRST attached image is the main character: orange-brown hooded coat, gas mask, red scarf, big backpack. Keep this design.
The SECOND attached image is the relic. Keep its design exactly.
The THIRD attached image shows the art style and mood. Match its style and pixel density.

SCENE: the bottom of a tall, dark shaft in an abandoned warehouse, overgrown with thick roots. Broken pallets and bent shelves lie around. In the right third of the picture, the relic floats a hand's width above the cracked floor, in the middle of a torn old backpack that has burst open. Small bits of rubble hang still in the air around it. Nearby roots bend away from it.
In the left third, the main character stands at a safe distance, seen from the side and slightly from behind, small in the big space. They have stopped. One hand is half raised and does not reach out. They do not touch it.
LIGHT: the whole room is dull gray-brown and dark. The only strong color is the violet light around the relic, with a thin edge of teal. A little of it falls on the character's coat and on the roots.
MOOD: quiet, wrong, too big for one person. Not a treasure, a danger.
No other people, no monsters, no dead body, no blood.
Keep the main things away from the top and bottom edges. Leave the lower 20 percent calm and dark.
Aspect ratio 21:9.
```

確かめるところ：左に主人公、右に浮かぶ遺物。主人公は触っていない。遺物の形が5枚目と同じ。紫の光が遺物のまわりだけにある。文字がなく、下のほうが暗く空いている（ゲームで文章を重ねる）。

## ゲームでの使い方

- `MOV`：1〜2が待機、3〜6が四つ足の走り、7が高速移動、8が急停止。`ATK`：1〜2が射撃、3〜4が爪、5〜6が跳びかかり、7が弱点の出た姿、8が倒れた姿。
- オーラは体の後ろに重ね、後半は濃くする。残像、爪の跡、弾、銃口の火もゲーム側で重ねる。
- `RL-R3` は撃破後の部屋に置く。`EV-R3` は発見の場面で1度だけ出す。遺物は持ち帰れず、品物アイコンは作らない。
