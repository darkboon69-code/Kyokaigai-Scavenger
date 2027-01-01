# Geminiに渡すもの：銃を下ろして持つ腕と、品を拾う動き（2枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ✅ | 1 | `PL-A0-LOW` | 銃を下ろして持つ腕（8コマ） | ① [`CARRY-GUIDE`](guide/CARRY-GUIDE.png) ② `PL-A0-ARM` | 16:9 |
| ✅ | 2 | `PL-A0-PCK` | 品を拾う動き（6コマ） | ① [`PICKUP-GUIDE`](guide/PICKUP-GUIDE.png) ② `PL-A0-REF` | 3:2 |

**2枚とも受領して組み込み済み。描き直しは不要。**

- 2枚は別々の絵なので、どちらから頼んでもよい。1枚ごとに**新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- **銃と品は描かない**。手は銃を握った形で描いてもらい、装備中の銃をゲーム側で握らせる。拳銃も散弾銃も、同じ絵で持てる。
- 背景消しや縮小はしない。名前は `PL-A0-LOW.png` と `PL-A0-PCK.png`。

## 貼り付ける文

### 1. PL-A0-LOW　銃を下ろして持つ腕

添付：① `CARRY-GUIDE` ② `PL-A0-ARM`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough flat guide for a sheet of 8 detached character arms, 4 columns by 2 rows, for a 2D side view game. The character faces right and carries a gun in a LOWERED, relaxed position while walking and running, not aiming.

Redraw every arm as finished pixel art, exactly like the arms in the SECOND attached image: the same rust-orange patched coat sleeve with folds and stitching, the same thick cuff with a button, the same worn dark brown fingerless glove with bare fingertips, the same dark brown outlines, the same pixel size.

POSES ARE THE MOST IMPORTANT THING. In every cell keep the exact position and angle of the shoulder, elbow, forearm and hand, and the same arm thickness and length as the guide. All 8 poses are different. Do not straighten or raise any arm.

TOP ROW, cells 1 to 4: the NEAR arm, in the normal bright sleeve color, ending in a round closed shoulder like the top left arm of the second image. The hand is GRIPPING A PISTOL GRIP: thumb and three fingers curled tightly around it, index finger straight along the gun. The gun itself is INVISIBLE. Do not draw any gun.
Cell 1: standing, arm lowered, gun hand in front of the thigh, pointing down and forward.
Cell 2: running, gun hand swung forward, still low.
Cell 3: running, elbow pulled back, gun hand beside the hip, pointing down.
Cell 4: carrying a long gun low, gun hand at the hip, elbow behind.

BOTTOM ROW, cells 5 to 8: the FAR arm, clearly DARKER, like the bottom arms of the second image.
Cell 5: hanging down, empty relaxed hand, fingers slightly curled.
Cell 6: running, swung forward, loose fist.
Cell 7: running, swung back, loose fist.
Cell 8: supporting a long gun from below, palm up, fingers open and slightly curled.

Exactly one arm in each cell. No body, no head, no gun, no weapon, no object in any hand. Exactly five fingers on a hand.
Crisp hard-edged pixel art with very small pixels, dark brown outlines, never pure black. Show stitching, seams, fabric wear and patches.
Perfectly flat solid pure green #00FF00 background. No green on the arms. No shadow, no motion lines, no blur, no glow, no text, no numbers, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

### 2. PL-A0-PCK　品を拾う動き

添付：① `PICKUP-GUIDE` ② `PL-A0-REF`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell guide of a character picking up a small item from the ground and putting it into the backpack, 3 columns by 2 rows. The head, mask, scarf, coat and backpack are already finished pixel art. The arms and legs are only rough flat placeholder shapes.

Replace the placeholder arms and legs with fully drawn pixel art, exactly as on the character in the SECOND attached image: rust-orange patched coat sleeves with folds, cuffs with a button, worn dark brown fingerless gloves, baggy gray-brown patched trousers, cloth wraps around the shins, worn brown leather boots.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the shoulders, elbows, hands, knees and feet from the guide. All 6 poses are different. Do not repeat a pose.
The LIGHTER arm and leg are near, in front. The DARKER arm and leg are far, behind. Keep the far ones clearly darker in every cell.

The FAR hand keeps holding a pistol, pointing forward and down, in all 6 cells: a closed hand gripping a pistol grip, index finger straight along the gun. The gun itself is INVISIBLE. Do not draw any gun.
The NEAR hand does the picking up. The item is INVISIBLE too. Do not draw any item.

Cell 1: starts to bend down, the near hand moves forward.
Cell 2: down on the near knee, the near hand reaches toward the ground, fingers open.
Cell 3: bent lowest, the near hand closes around a small item just above the ground.
Cell 4: the body rises, the near hand holds the small item in front of the chest.
Cell 5: almost standing, the near hand reaches back over the shoulder and pushes the item into the top of the backpack. This hand is in front of the backpack.
Cell 6: standing up again, the near hand comes back empty.

Keep the head, mask, scarf, coat and backpack the same size, angle and place in each cell as in the guide. Join the near sleeve naturally to the shoulder. The old empty short sleeve must not remain visible. Finish the ragged lower edge of the coat naturally over the thighs.
Strict side view facing right. Exactly two arms and two legs in every cell. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the arms and legs as on the head and coat.
Perfectly flat solid pure green #00FF00 background. No green on the character. No gun, no item, no ground line, no shadow, no motion lines, no blur, no text, no numbers, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

## ゲームでの使い方（組み込み済み）

- **下ろす**：ロックオンも射撃も装填もしていないとき。銃は手に握ったまま、銃口を前の下へ向ける。体と脚は今の絵のまま、腕だけを替える。
- **構える**：射撃ボタンを押すと、狙う相手を選んですぐ構えに戻る。初撃を遅らせない。射撃をやめたら約0.4秒おいて、0.2秒で下ろす。
- **腕の使い分け**：立ち・しゃがみ・空中は1と5。走りは、脚に合わせて2と7、3と6を行き来し、途中は腕ごと回してつなぐ。散弾銃は4と8。近接武器は今の構えのまま。
- **拾う**：約0.5秒。拾う間、銃は奥の手に持ち替える。品は3〜5コマ目で手前の手に重ね、背中へしまうと消える。品はボタンを押した瞬間に手に入り、動く・撃つ・回避・傷を受けるのどれかで動きを打ち切るので、戦闘のじゃまをしない。空中と走りの途中では動きを出さない。
- 位置は `tools/asset-recipe.json` の `low` と `pick`、動きは `src/render/carry.ts`。
- 見本と確認用の絵（`out/carry.png`）は `tools/carry_guide.py` で作る。
