# Geminiに渡すもの：リュック5段階と、普通の野犬（2枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ⬜ | 1 | `PL-BAG` | リュック5段階（1枚に6マス） | ① [`BAG-GUIDE`](guide/BAG-GUIDE.png) ② `PL-A0-REF` | 3:2 |
| ⬜ | 2 | `EN-R1-01` | 普通の野犬（8コマ。変異野犬と差し替える） | ① [`STRAY-GUIDE`](guide/STRAY-GUIDE.png) ② `ST-00` | 16:9 |

- 1枚ごとに**新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。どちらが先でもよい。
- 背景消しや縮小はしない。名前は `ID.png`。

## 貼り付ける文

### 1. PL-BAG　リュック5段階

添付：① `BAG-GUIDE` ② `PL-A0-REF`　／　比率：3:2

```text
Edit the FIRST attached image. It is a sheet of 6 backpacks for a 2D side view game, 3 columns by 2 rows. Cell 1 is finished pixel art. Cells 2 to 6 are only rough flat placeholder shapes.

Keep cell 1 exactly as it is. Replace the placeholder in cells 2 to 6 with fully drawn pixel art backpacks, in the same style as cell 1 and as the character in the SECOND attached image: same pixel size, same dark brown outlines, same worn hand-repaired look, same light from the upper left.

SIZE AND PLACE ARE THE MOST IMPORTANT THING. In every cell, keep the exact height, width and position of the guide shape. The packs get bigger from cell 2 to cell 6.
Strict side view. The wearer is NOT drawn. The wearer's back is on the RIGHT side of each pack, so the right side is a straight, flat, vertical back panel. The pockets and the load are on the LEFT. The bottom of every pack sits on the same line as in the guide.

Cell 2: PATCHED RUCKSACK. A bigger brown canvas rucksack covered with mismatched sewn patches, one low outer pocket with a flap, a rolled beige blanket tied on top.
Cell 3: CANVAS HIKING PACK. A tall faded mustard canvas pack, buckled top lid, two outer pockets one above the other, leather straps, a rolled sleeping bag on top.
Cell 4: STEEL PIPE CARRY FRAME. A frame of rusty bent steel pipes, two gray-brown cloth bundles tied to it with rope one above the other, a small pouch, a rolled tarp on top.
Cell 5: BIG ARMY SURPLUS PACK. A very large faded olive-gray military pack, heavy top lid, webbing, two big pockets, metal buckles, a thick bedroll on top. No symbols.
Cell 6: PORTER'S TOWERING LOAD. A tall steel frame loaded with a large canvas sack below, a wooden crate in the middle, a cloth bundle above, a small dented fuel can and a pouch hanging on the left, two bedrolls on top, all lashed down with rope.

Each pack must be clearly different in color and outline, so that a player can tell them apart at a small size. Do not draw loose shoulder straps on the right side. Nothing may stick out past the right edge of the guide shape.
Olive must stay grayish and dull, never bright green.
Perfectly flat solid pure green #00FF00 background, also in the gaps between ropes and pipes. No person, no ground line, no shadow, no glow, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

### 2. EN-R1-01　普通の野犬

添付：① `STRAY-GUIDE` ② `ST-00`　／　比率：16:9

```text
Edit the FIRST attached image. It is an 8-cell pose guide for a dog enemy in a 2D game, 4 columns by 2 rows. The dog in it is only a rough placeholder.

Replace the placeholder in every cell with a fully drawn pixel art ORDINARY STRAY DOG: a real, natural, medium-large mixed-breed dog that has lived on the street for a long time. Lean but healthy enough to run, short dusty tan-brown fur with a darker back and a paler belly and muzzle, a little dirty and scruffy, normal ears, normal brown eyes, normal muzzle and teeth, a worn faded red cloth collar left from a former owner.
This is a REALISTIC ANIMAL, NOT A MONSTER. No mutation, no bare skin patches, no exposed ribs or bones, no wounds, no scars, no blood, no glowing eyes, no oversized jaw or fangs, no spikes.
Take the art style, level of detail and muted color palette from the SECOND attached image. Take only the style from it, not its person or its background.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the body, head, tail and each leg from the guide. All 8 poses are different. Do not repeat a pose, do not add or remove legs: exactly 4 legs in every cell.
The LIGHTER legs are the near legs, in front. The DARKER legs are the far legs, behind. Keep the far legs clearly darker in every cell.

Cell 1: standing still and watchful, head up, mouth closed.
Cell 2: standing, breathing out, head lower, mouth closed.
Cell 3: running, all four legs gathered under the body, feet off the ground.
Cell 4: running, pushing off with the hind legs, front legs lifted forward.
Cell 5: running, fully stretched in the air, front legs forward and hind legs back.
Cell 6: running, landing on the front legs, hind legs tucked forward.
Cell 7: crouching low before an attack, chest near the ground, hips high, lips pulled back in a growl like a real angry dog.
Cell 8: leaping forward to bite, body tilted up, mouth open.

It must be the same dog in all 8 cells: same size, same fur pattern, same collar, same place in each cell as in the guide.
Strict side view facing right. Crisp hard-edged pixel art, dark brown outlines, never pure black.
FINE DETAIL: use very small pixels, so that the dog is about 220 pixels long. Clearly show short fur tufts, muscles, the nose and the frayed collar.
Perfectly flat solid pure green #00FF00 background. No green on the dog. No ground line, no shadow, no motion lines, no blur, no glow, no text, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

## できた絵の確かめ方

- リュック：6マスで、大きさが段階ごとに増え、右側（背中側）が縦にまっすぐ。人や地面が描かれていない
- 野犬：脚が4本、8コマの姿勢がすべて違い見本と同じ。肋骨・はげ・傷・大きな牙がなく、普通の犬に見える
- どちらも背景が緑一色

## ゲームでの使い方

- **リュック**：1マス目は大きさの基準で、ゲームでは使わない。2〜6マス目が段階1〜5。届くまでは `tools/bag_temp.py` で作った仮の絵（今のリュックを大きくしたもの）を使っている。`assets-raw/PL-BAG.png` を差し替えて `node tools/build-assets.mjs` を実行すれば入れ替わる（背中側の端と底は自動で合わせる）。
- 主人公の体の絵からは、描き込まれていたリュックを切り離してある。姿勢ごとの位置と傾きは `tools/asset-recipe.json` の `bag.poses`。体の描き直しは要らない。
- **野犬**：コマの順・大きさは今までと同じ。届いたら `assets-raw/EN-R1-01.png` を差し替え、`src/data/enemies.json` の頭の位置（弱点）を合わせ直す。
