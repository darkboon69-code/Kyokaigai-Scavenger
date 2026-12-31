# Geminiに渡すもの：走りの描き直し

> **Aが完成し、`assets-raw/PL-A0-RUN.png` として組み込み済み。Bは作らなくてよい**（Aの手前と奥の足を加工で入れ替えて12コマにした）。以下は記録として残す。

今の走りがぎこちないのは、8コマのうち**実質3種類のポーズしかない**ため。片足ぶん6ポーズ、左右で**12コマ**に増やす。

言葉だけでは同じポーズが繰り返されやすいので、正しい脚の形を描いた**見本画像をなぞってもらう**。

## 用意する画像

| 画像 | 役割 | 場所 |
| :--- | :--- | :--- |
| `RUN-GUIDE-A.png` | ポーズの見本（手前の足が前に出る） | [guide/RUN-GUIDE-A.png](guide/RUN-GUIDE-A.png) |
| `RUN-GUIDE-B.png` | ポーズの見本（奥の足が前に出る） | [guide/RUN-GUIDE-B.png](guide/RUN-GUIDE-B.png) |
| `PL-A0-REF.png` | 主人公の見た目 | 先日作ったもの |

## 手順

| 済 | 順 | 作るもの | 添付する画像（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :-- |
| ✅ | 1 | `PL-A0-RUN-A.png` | ① `RUN-GUIDE-A.png` ② `PL-A0-REF.png` | 3:2 |
| 不要 | 2 | `PL-A0-RUN-B.png` | ① `RUN-GUIDE-B.png` ② できた `PL-A0-RUN-A.png` | 3:2 |

- **Aだけでもかまわない**。Bがうまくいかなければ、Aから加工して反対の足を作れる。
- 1枚ごとに**新しい会話**で頼む。前の絵に引きずられにくい。
- 大きいサイズ（2K）を選べるなら選ぶ。背景消しや縮小はしない。

## 1. PL-A0-RUN-A

添付：① `RUN-GUIDE-A.png` ② `PL-A0-REF.png`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell run cycle pose guide, 3 columns by 2 rows. The upper body is already finished pixel art. The legs are only rough placeholder shapes.

Replace the placeholder legs with fully drawn pixel art legs of this character: baggy gray-brown patched trousers, cloth wraps around the shins, worn brown leather boots, exactly as in the SECOND attached image.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of each thigh, knee, shin and foot from the guide. All 6 leg poses are different. Do not repeat a pose, do not swap the legs, do not make the poses more similar to each other.
The LIGHTER leg is the near leg, in front. The DARKER leg is the far leg, behind. Keep the far leg clearly darker in every cell.

Cell 1: near foot touches the ground in front, heel first. Far leg is bent behind, foot lifted.
Cell 2: near leg takes the weight, knee bent. Far heel is folded up high behind.
Cell 3: near foot is flat under the body. Far knee passes beside it, far foot tucked up behind.
Cell 4: near foot is behind the body, pushing on its toes. Far knee is raised in front.
Cell 5: near leg stretches far back, only the toe tip near the ground. Far leg swings forward.
Cell 6: both feet are off the ground. Near leg trails behind, far leg reaches forward.

Keep the upper body, head, mask, scarf, coat and backpack the same size and in the same place in each cell as in the guide. Finish the ragged lower edge of the coat naturally over the thighs, swaying slightly backward.
NO ARMS and no hands: keep the short empty sleeve as it is. No weapon.
Strict side view facing right. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the legs as on the upper body.
Perfectly flat solid pure green #00FF00 background. No green on the character. No ground line, no shadow, no motion lines, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

## 2. PL-A0-RUN-B

添付：① `RUN-GUIDE-B.png` ② できあがった `PL-A0-RUN-A.png`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell run cycle pose guide, 3 columns by 2 rows. The upper body is already finished pixel art. The legs are only rough placeholder shapes.

Replace the placeholder legs with fully drawn pixel art legs in exactly the same style, colors, size and detail as the legs in the SECOND attached image. The second image shows the other half of the same run cycle. Take only the drawing style from it, NOT its poses.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of each thigh, knee, shin and foot from the FIRST image. All 6 leg poses are different. Do not repeat a pose, do not swap the legs.
The LIGHTER leg is the near leg, in front. The DARKER leg is the far leg, behind. Keep the far leg clearly darker in every cell.

Cell 1: the DARK far foot touches the ground in front, heel first. Light near leg is bent behind, foot lifted.
Cell 2: the dark far leg takes the weight, knee bent. Light near heel is folded up high behind.
Cell 3: the dark far foot is flat under the body. Light near knee passes in front of it, near foot tucked up behind.
Cell 4: the dark far foot is behind the body, pushing on its toes. Light near knee is raised in front.
Cell 5: the dark far leg stretches far back, only the toe tip near the ground. Light near leg swings forward.
Cell 6: both feet are off the ground. Dark far leg trails behind, light near leg reaches forward.

Keep the upper body, head, mask, scarf, coat and backpack the same size and in the same place in each cell as in the FIRST image. Finish the ragged lower edge of the coat naturally over the thighs, swaying slightly backward.
NO ARMS and no hands: keep the short empty sleeve as it is. No weapon.
Strict side view facing right. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the legs as on the upper body.
Perfectly flat solid pure green #00FF00 background. No green on the character. No ground line, no shadow, no motion lines, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

## できた絵の確かめ方

見本と並べて見る。

- **6コマの脚の形がすべて違う**（最重要。同じ形が2つあれば直してもらう）
- 見本と同じ足が前に出ている
- 奥の足が、手前の足より暗い
- 腕や手が生えていない
- 頭の大きさと位置が、見本から大きくずれていない
- 背景が緑一色で、地面の線や影がない

色や模様の小さな違い、数ピクセルのずれは、開発側で直せるので気にしなくてよい。

## 直してもらうときの文

ポーズが見本と違うとき（番号を変えて使う。見本をもう一度添付する）：

```text
The legs in cell 3 do not match the pose guide. Redraw only the legs in cell 3 so that each thigh, knee, shin and foot has exactly the same position and angle as in cell 3 of the attached guide. Keep all other cells exactly the same.
```

同じポーズが並んだとき：

```text
Cells 1 and 4 have the same leg pose. Every cell must be different. Redraw all legs by tracing the attached pose guide cell by cell. Keep the upper body unchanged.
```

腕が生えたとき：

```text
Remove all arms and hands from every cell. Keep only the short empty sleeve at the shoulder. Keep everything else exactly the same.
```

**何度やっても揃わないとき**：見本の1コマだけを切り取って添付し、1コマずつ頼む。名前は `PL-A0-RUN-A_1.png` 〜 `_6.png` とする。
