# Geminiに渡すもの：ハンドガンの握りを両手で包んで持つ腕（1枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☐ | 1 | `PL-A0-GRP` | ハンドガンの握りを両手で包んで持つ腕（構え2組、下ろす2組） | ① [`GRIP-GUIDE`](guide/GRIP-GUIDE.png) ② `PL-A0-TWO` | 16:9 |

- **新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- **体と銃は描かない**。銃はゲーム側で両手の下に重ねるので、武器を替えても使える。
- 背景消しや縮小はしない。名前は `PL-A0-GRP.png`。

## 貼り付ける文

### 1. PL-A0-GRP　ハンドガンの握りを両手で包んで持つ腕

添付：① `GRIP-GUIDE` ② `PL-A0-TWO`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough flat guide for a sheet of 8 detached character arms, 4 columns by 2 rows, for a 2D side view game. The character faces right and holds ONE HANDGUN WITH BOTH HANDS ON THE SAME PISTOL GRIP, like a real two-handed pistol stance. The second hand is wrapped around the first hand. It is not on the barrel.

Redraw every arm as finished pixel art, exactly like the arms in the SECOND attached image: the same rust-orange patched coat sleeve with folds and stitching, the same thick cuff with a button, the same worn dark brown fingerless glove with bare fingertips, the same dark brown outlines, the same pixel size. Take only the style from the second image, not its poses or its hand positions.

POSES ARE THE MOST IMPORTANT THING. In every cell keep the exact position and angle of the shoulder, elbow, forearm and hands, and the same arm thickness and length as the guide. Do not make the cells identical. Do not straighten, raise or lower any arm.

Each column is one pose: the top arm and the bottom arm belong to the same character and meet at the same grip.
Column 1: aiming straight ahead.
Column 2: aiming diagonally up.
Column 3: standing, gun lowered, pointing forward and down.
Column 4: running, gun lowered in front of the belly.

TOP ROW, cells 1 to 4: the NEAR arm, in the normal bright sleeve color, with a round closed shoulder, ending in BOTH HANDS CLASPED TOGETHER around a pistol grip. We see the back of the near hand squeezing the grip, its index finger straight and pointing where the gun points. Over the front of that hand, just below the index finger, lie three stacked fingers of the OTHER hand, coming around from behind and pressing tightly over the knuckles of the near hand. In the guide these are the three darker fingers. They wear the same fingerless glove, a little darker, with bare fingertips. The two hands read as one tight, compact, strong grip with no gap between them. Only the fingers of the other hand are visible here, no second wrist and no second sleeve.

BOTTOM ROW, cells 5 to 8: the FAR arm alone, clearly DARKER, with a round closed shoulder and a bent elbow. The hand is half closed, as if cupping another fist, thumb on top, fingers curled forward. Not an open flat hand and not pointing.

The gun itself is INVISIBLE in every cell. Do not draw any gun, grip, magazine, barrel or bar.
Exactly one arm in each cell. No body, no head, no object. In the top row exactly one straight index finger and exactly three wrapped fingers are visible, plus the back of the near hand.
The upper end of every sleeve is plain cloth, no dark hole and no dark disc.
Crisp hard-edged pixel art with very small pixels, dark brown outlines, never pure black. Show stitching, seams, fabric wear and patches.
Perfectly flat solid pure green #00FF00 background. No green on the arms. No shadow, no motion lines, no blur, no glow, no text, no numbers, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

## ゲームでの使い方（絵が届いたら組み込む）

- ハンドガンだけに使う。今の「奥の手で銃の前側をつかむ」形を、両手で握りを包む形に替える。散弾銃は今のまま、奥の手で先台を支える。
- 腕は上腕・前腕・手に切り分け、今と同じ仕組み（`src/render/arms.ts`）で、どの角度でも両手が握りに届くようにする。1列目を水平と下向き、2列目を上向き、3列目を下ろした姿、4列目を走りに使う。
- 重ね順は、体 → 奥の腕 → 銃 → 両手を重ねた手前の腕。奥の腕は胸の前を通るので体の手前に出し、両腕が見えるようにする。
- 装填の動き、品を拾う動き、近接武器は変えない。
- 見本と確認用の絵（`out/grip.png`）は `tools/grip_guide.py` で作る。
