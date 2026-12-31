# Geminiに渡すもの：敵対スカベンジャー（1枚）

R1に出る人間の敵。主人公と同じく廃墟をあさる者で、縄張りに入った相手を撃つ。**現実にいそうな人間**として描き、怪物や超人にはしない。

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ✅ | 1 | `EN-R1-03` | 敵対スカベンジャー（8コマ） | ① [`RAIDER-GUIDE`](guide/RAIDER-GUIDE.png) ② `ST-00` | 16:9 |

受領して組み込み済み。作り直すときは下の手順で頼む。

- **新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `ID.png`。

## 貼り付ける文

### 1. EN-R1-03　敵対スカベンジャー

添付：① `RAIDER-GUIDE` ② `ST-00`　／　比率：16:9

```text
Edit the FIRST attached image. It is an 8-cell pose guide for a human enemy in a 2D side view game, 4 columns by 2 rows. The figure in it is only a rough flat placeholder.

Replace the placeholder in every cell with a fully drawn pixel art HOSTILE SCAVENGER: an ordinary adult who lives by searching ruins, tired, thin and wary. Chibi proportions exactly as in the guide, about 2.5 heads tall with a big head.
CLOTHES: a worn hooded raincoat in dull slate blue-gray, wet stains, tape repairs and one mismatched patch, hood up; a dirty off-white cloth dust mask over the nose and mouth; narrowed eyes in the shadow of the hood; brown work gloves; baggy gray-brown trousers; muddy black-brown rubber boots; a small brown canvas bag behind the hip.
GUN: one crude homemade long gun, made of a steel water pipe and a carved wooden stock, held together with wire and tape. The same gun in every cell.
This is a REALISTIC PERSON, NOT A MONSTER and not a soldier. No armor, no glowing eyes, no spikes, no skulls, no blood, no wounds.
Take the art style, level of detail and muted color palette from the SECOND attached image. Take only the style from it. Do not copy its person: no orange coat, no gas mask, no red scarf, no large backpack.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the head, body, both arms, both legs and the gun from the guide. All 8 poses are different. Do not repeat a pose. Exactly two arms and two legs in every cell. Both hands hold the gun in every cell.
The LIGHTER arm and leg are near, in front. The DARKER arm and leg are far, behind. Keep the far ones clearly darker in every cell.

Cell 1: standing guard, gun held low, pointing down and forward.
Cell 2: the same, breathing out, body a little lower.
Cell 3: walking, the near foot lands in front, the far foot is behind.
Cell 4: walking, standing on the near foot, the far foot is lifted and passes.
Cell 5: walking, the far foot lands in front, the near foot is behind.
Cell 6: walking, standing on the far foot, the near foot is lifted and passes.
Cell 7: aiming. Wide low stance, stock at the shoulder, gun exactly horizontal.
Cell 8: recoil just after the shot. Same stance, upper body pushed back, muzzle slightly up. NO muzzle flash and NO smoke.

It must be the same person in all 8 cells: same size, same clothes, same patch, same gun, same place in each cell as in the guide.
Strict side view facing right. Crisp hard-edged pixel art, dark brown outlines, never pure black.
FINE DETAIL: use very small pixels, so that the person is about 200 pixels tall. Clearly show cloth folds, seams, tape, glove fingers and wire on the gun.
Perfectly flat solid pure green #00FF00 background, also between the arms, the legs and the gun. No green on the person. No ground line, no shadow, no motion lines, no blur, no glow, no text, no grid lines.
Aspect ratio 16:9, exactly 8 cells, 4 columns by 2 rows, same layout as the guide.
```

## できた絵の確かめ方

- 8コマの姿勢がすべて違い、見本と同じ。腕2本、脚2本で、どのコマも両手で銃を持っている
- 3と5で、前に出る足が入れ替わっている（明るい足→暗い足）
- 青灰色の雨具と白い防じんマスクで、主人公と見間違えない
- 銃口の火や煙、影がなく、背景が緑一色

## ゲームでの使い方

- コマの順はほかの敵と同じ：1〜2が待機、3〜6が歩き、7が予備動作（狙う）、8が攻撃（撃った直後）。
- 狙いの上下は、腰から上を傾けて合わせる。銃口の火と弾はゲーム側で描く。
- 見本は `tools/raider_guide.py` で作る。野犬と同じ大きさのマスなので、表示の倍率も同じ（身長は主人公とほぼ同じ約120px）。
