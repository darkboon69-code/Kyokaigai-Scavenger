# Geminiに渡すもの：両腕を前へ伸ばしてハンドガンを撃つ腕（1枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☐ | 1 | `PL-A0-AIM` | 両腕を伸ばして両手で構える姿4つ、撃った瞬間4つ | ① [`AIM-GUIDE`](guide/AIM-GUIDE.png) ② `PL-A0-GRP` | 16:9 |

- **新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- 前の `PL-A0-GRP` は、見本の奥の腕がひじを深く折った形だったため、腕を折りたたんで見えた。今回は**2本の腕をまとめて1枚に描き、どちらもほぼまっすぐ伸ばす**。
- 手前の手は右手なので、**手の甲**を見せる（前回は指先が見えて、手のひら側のようになっていた）。
- v0.19.7で、今の素材だけでも両腕を伸ばした姿になった。この依頼は、さらに良くしたいとき用。
- **体と銃は描かない**。銃はゲーム側で両手の下に重ねる。背景消しや縮小はしない。名前は `PL-A0-AIM.png`。

## 貼り付ける文

### 1. PL-A0-AIM　両腕を前へ伸ばしてハンドガンを撃つ腕

添付：① `AIM-GUIDE` ② `PL-A0-GRP`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough flat guide for a sheet of 8 pairs of detached character arms, 4 columns by 2 rows, for a 2D side view game. The character faces right and fires a handgun with BOTH ARMS STRETCHED OUT FORWARD and BOTH HANDS on the same pistol grip, like a police shooting stance seen from the side.

Redraw every pair as finished pixel art, exactly in the style of the SECOND attached image: the same rust-orange patched coat sleeves with folds and stitching, the same thick cuff with a button, the same worn dark brown fingerless gloves with bare fingertips, the same dark brown outlines, the same pixel size. Take only the style from the second image. Its arms are folded at the elbow. DO NOT copy those folded poses.

THE MOST IMPORTANT THING: in every cell TWO SEPARATE ARMS are clearly visible and BOTH ARE ALMOST STRAIGHT, reaching forward to the same pair of hands. Keep the exact position, angle, length and thickness of both arms as in the guide. The elbows are only very slightly bent. No folded arm, no V-shaped elbow, no arm tucked against a chest.

In every cell:
- The NEAR arm is in front, in the normal bright sleeve color, from a round closed shoulder at the left to the hands at the right.
- The FAR arm runs parallel, just BELOW and behind the near arm, clearly DARKER. Its sleeve, its own cuff and its own wrist are visible below the near arm along the whole length, so that anyone sees two arms at a glance. A dark outline separates the two arms.
- The NEAR hand is the character's RIGHT hand, seen from outside. We see only the BACK OF THE HAND: the worn glove leather, the knuckles, and one straight index finger pointing where the gun points. The other fingers curl away from the viewer around the invisible grip, so their fingertips, the palm and the thumb are HIDDEN. Never show the palm side or a row of bare fingertips on this hand.
- The FAR hand is the LEFT hand. It supports the near hand from below and from the front: its fingers cup the bottom front edge of the near fist. It is darker, partly hidden behind the near hand, and connected to the far wrist.

TOP ROW, aiming. Cell 1: straight ahead. Cell 2: diagonally up. Cell 3: steeply up. Cell 4: diagonally down.
BOTTOM ROW, the instant of firing, same four directions. The arms stay stretched out, only the hands and the index finger kick slightly upward, as in the guide.
Do not make the cells identical.

The gun itself is INVISIBLE in every cell. Do not draw any gun, grip, magazine, barrel, bar, muzzle flash or smoke.
No body, no head, no scarf, no backpack. Exactly two arms and two hands in each cell.
Ignore the hands in the second image: they show fingertips on the wrong side.
The shoulder ends of both sleeves are plain round cloth, no dark hole and no dark disc.
Crisp hard-edged pixel art with very small pixels, dark brown outlines, never pure black. Show stitching, seams, fabric wear and patches.
Perfectly flat solid pure green #00FF00 background. No green on the arms. No shadow, no motion lines, no blur, no glow, no text, no numbers, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

## ゲームでの使い方（届いたら）

- 2本の腕と両手で1枚の絵として、手前の肩を支点に重ねる。銃は手の下に描く。狙う角度に近い絵を選び、差の分だけ回す。
- 下の段は、撃った直後の数コマだけに使う。銃を下ろしているときは、今の片手の姿のまま。
- 届くまでは、今の素材で両腕を前へ伸ばした姿を使う（`src/render/game-view.ts` の `clasp`）。
- 見本と確認用の絵（`out/aim.png`）は `tools/aim_guide.py` で作る。
