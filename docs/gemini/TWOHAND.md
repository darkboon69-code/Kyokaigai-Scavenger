# Geminiに渡すもの：銃を下ろして両手で持つ腕（1枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☑ | 1 | `PL-A0-TWO` | 銃を下ろして両手で持つ腕（立つ1組、走る3組） | ① [`TWOHAND-GUIDE`](guide/TWOHAND-GUIDE.png) ② `PL-A0-LOW` | 16:9 |

- **新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- **体と銃は描かない**。走る体と脚は今の絵を使い、装備中の銃をゲーム側で両手に握らせる。
- 背景消しや縮小はしない。名前は `PL-A0-TWO.png`。

## 貼り付ける文

### 1. PL-A0-TWO　銃を下ろして両手で持つ腕

添付：① `TWOHAND-GUIDE` ② `PL-A0-LOW`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough flat guide for a sheet of 8 detached character arms, 4 columns by 2 rows, for a 2D side view game. The character faces right and moves while holding one gun low in front of the belly with BOTH HANDS, muzzle pointing forward and down, not aiming.

Redraw every arm as finished pixel art, exactly like the arms in the SECOND attached image: the same rust-orange patched coat sleeve with folds and stitching, the same thick cuff with a button, the same worn dark brown fingerless glove with bare fingertips, the same dark brown outlines, the same pixel size. Take only the style from the second image, not its poses.

POSES ARE THE MOST IMPORTANT THING. In every cell keep the exact position and angle of the shoulder, elbow, forearm and hand, and the same arm thickness and length as the guide. The differences between the cells are small but important. Do not make the cells identical. Do not straighten, raise or lower any arm.

Each column is one pose: the top arm and the bottom arm hold the same gun together.
Column 1: standing still.
Column 2: running, the foot lands, both hands sink lower.
Column 3: running, both hands are pulled closer to the belly.
Column 4: running, in the air, both hands swing up and forward.

TOP ROW, cells 1 to 4: the NEAR arm, in the normal bright sleeve color, with a round closed shoulder and the elbow bent behind. The hand is GRIPPING A PISTOL GRIP: thumb and three fingers curled tightly around it, index finger straight along the gun, pointing forward and down as in the guide.

BOTTOM ROW, cells 5 to 8: the FAR arm, clearly DARKER, with a round closed shoulder, reaching forward and down. The hand is a CLOSED FIST WRAPPED AROUND THE FRONT PART OF THE GUN, a round bar about as thick as a thumb. We see the curled fingers and bare fingertips. No finger is straight. The hand is not open.

The gun itself is INVISIBLE in every cell. Do not draw any gun, barrel or bar.
Exactly one arm in each cell. No body, no head, no object in any hand. Each hand has one thumb and four fingers.
The upper end of every sleeve is plain rust-orange cloth, no dark hole and no dark disc.
Crisp hard-edged pixel art with very small pixels, dark brown outlines, never pure black. Show stitching, seams, fabric wear and patches.
Perfectly flat solid pure green #00FF00 background. No green on the arms. No shadow, no motion lines, no blur, no glow, no text, no numbers, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

## ゲームでの使い方（組み込み済み、v0.19.2）

- 1列目の手前と奥の腕を、上腕・前腕・手に切り分けて使う（`tools/build-assets.mjs`、寸法は `tools/asset-recipe.json` の `two`）。
- 銃の位置と角度が先に決まり、両手が銃に届くようにひじの曲がりを計算する（`src/render/arms.ts`）。構え、下ろした姿、走り、しゃがみ、空中、滑る姿勢、装填中の奥の手に使う。腕が届かない角度では、銃を体へ引き寄せる。
- 銃ごとの持ち方は `asset-recipe.json` の `weapons`：`aim`（構えたときの握り）、`low`・`lowAngle`（下ろしたとき）、`support`（奥の手の位置）、`sway`（走りの揺れ）。新しい銃はこの4つを決めれば、両手で持てる。
- 奥の腕は体の裏、奥のこぶしだけ銃の手前に重ねる。走りの沈む・引き寄せる・浮くは、両手と銃をまとめて動かす（`src/render/carry.ts`）。
- 撃つとすぐ構えに戻り、初撃は遅れない。品を拾う動きと近接武器は変えない。
