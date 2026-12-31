# Geminiに渡すもの：両手の近接攻撃（3枚）

今の近接攻撃は、立ち姿のまま腕だけを回しているので軽く見える。**腰を落とし、両手で握り、踏み込んで打つ**体の絵を、動きごとに6コマ描いてもらう。

走りの描き直しと同じく、正しい姿勢を描いた**見本画像をなぞってもらう**。桃色の線は武器の向きの目印で、絵には残さない。武器は `MELEE.md` で受け取った5枚をゲーム側で重ねるので、**ここでは武器を描かない**。

**3枚すべて受け取り、組み込み済み。描き直しは不要。**

## 一覧

| 済 | 順 | ID | 使う武器 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ✅ | 1 | `PL-A0-MSW` 振り下ろし | 水道管・板金ナタ・コンクリ大槌 | ① [`MELEE-SWING`](guide/MELEE-SWING.png) ② `PL-A0-REF` | 3:2 |
| ✅ | 2 | `PL-A0-MSP` 槍の突き | 標識の槍 | ① [`MELEE-SPEAR`](guide/MELEE-SPEAR.png) ② `PL-A0-REF` | 3:2 |
| ✅ | 3 | `PL-A0-MKN` ナイフの突き | 研ぎ直しナイフ | ① [`MELEE-KNIFE`](guide/MELEE-KNIFE.png) ② `PL-A0-REF` | 3:2 |

- **まず1枚目だけ**送ってもらえれば、ゲームに入れて動きを確かめる。問題がなければ残り2枚へ進む。
- 1枚ごとに**新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `ID.png`。

## 貼り付ける文

### 1. PL-A0-MSW　振り下ろし（水道管・板金ナタ・コンクリ大槌）

添付：① `MELEE-SWING` ② `PL-A0-REF`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell attack pose guide, 3 columns by 2 rows. The head, mask, scarf, coat and backpack are already finished pixel art. The arms and legs are only rough flat placeholder shapes.

Replace the placeholder arms and legs with fully drawn pixel art, exactly as on the character in the SECOND attached image: rust-orange patched coat sleeves with folds, cuffs with a button, worn dark brown fingerless gloves, baggy gray-brown patched trousers, cloth wraps around the shins, worn brown leather boots.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the shoulders, elbows, hands, knees and feet from the guide. All 6 poses are different. Do not repeat a pose.
The LIGHTER arm and leg are near, in front. The DARKER arm and leg are far, behind. Keep the far ones clearly darker in every cell.

BOTH HANDS hold one long round handle. The magenta line only shows where that INVISIBLE handle is. ERASE the magenta line completely and draw what is behind it. Do NOT draw any weapon, stick or handle. Both hands are closed fists, curled around the empty grip along the direction of the line, thumb over the fingers. The two fists are stacked close together. The near fist is on the upper side, toward the weapon head. The far fist is just below it.

Cell 1: ready stance, both fists in front of the belly.
Cell 2: both fists rise in front of the chest.
Cell 3: full wind-up. Both fists are pulled back over the near shoulder, the far arm crosses in front of the chest, the body leans back, weight on the back leg.
Cell 4: the swing begins. Both fists move forward in front of the chin, the front foot steps out.
Cell 5: the hit. Both arms reach forward together, the body leans far into it, deep lunge, back leg stretched.
Cell 6: follow-through. Both fists end low in front of the front thigh, the body is bent forward.

Keep the head, mask, scarf, coat and backpack the same size, angle and place in each cell as in the guide. Join the near sleeve naturally to the shoulder. The old empty short sleeve must not remain visible. Finish the ragged lower edge of the coat naturally over the thighs.
Strict side view facing right. Exactly two arms and two legs in every cell. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the arms and legs as on the head and coat.
Perfectly flat solid pure green #00FF00 background. No green and no magenta on the character. No weapon, no ground line, no shadow, no motion lines, no swing trail, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

### 2. PL-A0-MSP　槍の突き（標識の槍）

添付：① `MELEE-SPEAR` ② `PL-A0-REF`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell attack pose guide, 3 columns by 2 rows. The head, mask, scarf, coat and backpack are already finished pixel art. The arms and legs are only rough flat placeholder shapes.

Replace the placeholder arms and legs with fully drawn pixel art, exactly as on the character in the SECOND attached image: rust-orange patched coat sleeves with folds, cuffs with a button, worn dark brown fingerless gloves, baggy gray-brown patched trousers, cloth wraps around the shins, worn brown leather boots.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the shoulders, elbows, hands, knees and feet from the guide. All 6 poses are different. Do not repeat a pose.
The LIGHTER arm and leg are near, in front. The DARKER arm and leg are far, behind. Keep the far ones clearly darker in every cell.

BOTH HANDS hold one long round handle. The magenta line only shows where that INVISIBLE handle is. ERASE the magenta line completely and draw what is behind it. Do NOT draw any weapon, stick or handle. Both hands are closed fists, curled around the empty grip along the direction of the line, thumb over the fingers. The two fists are far apart. The near fist is at the back of the handle. The far fist is in front, holding the handle farther forward.

Cell 1: ready stance, near fist beside the belly, far fist in front.
Cell 2: both fists start pulling back.
Cell 3: fully coiled. The near fist is pulled far behind the back hip, the far fist is in front of the belly, the body leans back and crouches.
Cell 4: both fists drive forward, the front foot steps out.
Cell 5: full thrust. Both arms reach far forward, deep lunge, back leg stretched.
Cell 6: both fists return halfway, the body rises.

Keep the head, mask, scarf, coat and backpack the same size, angle and place in each cell as in the guide. Join the near sleeve naturally to the shoulder. The old empty short sleeve must not remain visible. Finish the ragged lower edge of the coat naturally over the thighs.
Strict side view facing right. Exactly two arms and two legs in every cell. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the arms and legs as on the head and coat.
Perfectly flat solid pure green #00FF00 background. No green and no magenta on the character. No weapon, no ground line, no shadow, no motion lines, no swing trail, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

### 3. PL-A0-MKN　ナイフの突き（研ぎ直しナイフ）

添付：① `MELEE-KNIFE` ② `PL-A0-REF`　／　比率：3:2

```text
Edit the FIRST attached image. It is a 6-cell attack pose guide, 3 columns by 2 rows. The head, mask, scarf, coat and backpack are already finished pixel art. The arms and legs are only rough flat placeholder shapes.

Replace the placeholder arms and legs with fully drawn pixel art, exactly as on the character in the SECOND attached image: rust-orange patched coat sleeves with folds, cuffs with a button, worn dark brown fingerless gloves, baggy gray-brown patched trousers, cloth wraps around the shins, worn brown leather boots.

POSES ARE THE MOST IMPORTANT THING. In every cell, keep the exact position and angle of the shoulders, elbows, hands, knees and feet from the guide. All 6 poses are different. Do not repeat a pose.
The LIGHTER arm and leg are near, in front. The DARKER arm and leg are far, behind. Keep the far ones clearly darker in every cell.

BOTH HANDS hold one long round handle. The magenta line only shows where that INVISIBLE handle is. ERASE the magenta line completely and draw what is behind it. Do NOT draw any weapon, stick or handle. Both hands are closed fists, curled around the empty grip along the direction of the line, thumb over the fingers. The two fists are close together on a short knife handle. The near fist is in front. The far fist is pressed right behind it.

Cell 1: ready stance, both fists in front of the belly.
Cell 2: both fists are pulled back to the belt.
Cell 3: fully coiled. Both fists are at the near hip, the far arm crosses in front of the body, the body crouches and leans back.
Cell 4: both fists drive forward at chest height, the front foot steps out.
Cell 5: full stab. Both arms reach far forward together, deep lunge, back leg stretched.
Cell 6: both fists return halfway, the body rises.

Keep the head, mask, scarf, coat and backpack the same size, angle and place in each cell as in the guide. Join the near sleeve naturally to the shoulder. The old empty short sleeve must not remain visible. Finish the ragged lower edge of the coat naturally over the thighs.
Strict side view facing right. Exactly two arms and two legs in every cell. Same crisp hard-edged pixel art, same pixel size and dark brown outlines on the arms and legs as on the head and coat.
Perfectly flat solid pure green #00FF00 background. No green and no magenta on the character. No weapon, no ground line, no shadow, no motion lines, no swing trail, no blur, no text, no grid lines.
Aspect ratio 3:2, exactly 6 cells, 3 columns by 2 rows, same layout as the guide.
```

## できた絵の確かめ方

- 6コマの姿勢がすべて違い、見本と同じ
- 両手とも握りこぶしで、見本と同じ場所にある
- 腕が2本、脚が2本（増えたり消えたりしていない）
- 桃色の線と武器が残っていない
- 背景が緑一色で、影や動きの線がない

## ゲームでの使い方

- 1が構え、2〜3が振りかぶり、4〜5が攻撃、6が戻り。武器ごとの速さに合わせてコマの時間を変える。
- 武器は両こぶしの位置と桃色の線の角度に合わせて置き、握った指だけを武器の手前に重ねる。
- 走り・空中・しゃがみでは、上半身だけを今の脚に重ねる。狙いの上下は、腰から上を傾けて合わせる。
- こぶしの位置と角度は `tools/asset-recipe.json` の `motion`、コマの切り替えは `src/render/swing.ts`。
