# Geminiに渡すもの：水道管散弾銃（1枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ☐ | 1 | `W-SG-1` | 水道管散弾銃 | ① [`SHOTGUN-GUIDE`](guide/SHOTGUN-GUIDE.png) ② `W-HG-1` | 16:9 |

- **新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- 背景消しや縮小はしない。名前は `W-SG-1.png`。
- 届くまでは、見本の下書きをゲームで使っている。

## 貼り付ける文

### 1. W-SG-1　水道管散弾銃

添付：① `SHOTGUN-GUIDE` ② `W-HG-1`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough layout of a homemade pump-action shotgun for a 2D side view game, pasted together from parts of another gun. The wooden fore-end is only a flat placeholder.

Redraw the whole weapon as one finished, believable pixel art gun: a WATER PIPE SHOTGUN that a scavenger welded together from plumbing pipes and scrap. It must look like its own weapon, clearly different from the pistol in the SECOND attached image, but made by the same person: same pixel size, same dark brown outlines, same rust and worn steel colors, same light from the upper left.

POSITION AND SIZE ARE THE MOST IMPORTANT THING. Keep these exactly where the first image shows them:
- strict side view, horizontal, muzzle pointing RIGHT
- the pistol grip at the lower left, same place, same angle, same size
- the trigger and trigger guard just in front of the grip
- the pump fore-end under the barrel, at the same distance from the grip
- the muzzle at the same height and the same right end

PARTS:
- one thick main barrel made of a rusty steel water pipe, clearly thicker than a pistol barrel, with a threaded pipe coupling and a wide open round muzzle
- a thinner tube magazine of galvanized pipe directly below the barrel, closed with a pipe cap at the front
- a pump fore-end carved from old wood, dark brown, with cut grooves and a wrap of dirty cloth tape
- a short, blocky receiver of welded steel plates with bolts and weld seams, and one dark loading slot on its underside. No revolver cylinder, no coil spring, no big hammer
- a small red valve handle or a brass faucet part used as a knob on the receiver, so that everyone sees it is made of plumbing
- a steel hose clamp holding the two pipes together near the front
- a pistol grip of wood wrapped in worn beige cloth tape. No shoulder stock

Bold, simple outline that stays readable when shrunk to 70 pixels wide. Very small pixels, hard edges, dense detail: screws, weld beads, scratches, chipped paint.
One weapon only. No hands, no arms, no person, no shells or bullets lying around, no strap hanging down, no muzzle flash, no smoke, no shadow, no glow, no blur, no text, no numbers, no logo.
Nothing teal, nothing violet, no green on the weapon.
Perfectly flat solid pure green #00FF00 background, also in the gaps inside the trigger guard and between the pipes.
Aspect ratio 16:9.
```

## できた絵の確かめ方

- 真横から見た1丁だけで、銃口が右を向いている
- 握り・引き金・木の先台・銃口の位置が、見本とほぼ同じ
- 拳銃より太い水道管の銃身と、その下の細い筒が見える
- 手、弾、火、煙、影、文字がない
- 背景も、引き金の輪の中も、緑一色

## ゲームでの使い方

- 手前の手が握り、奥の手が木の先台を持つ。位置が大きくずれても、`tools/asset-recipe.json` の `weapons` の `W-SG-1`（`grip`・`muzzle`・`reach`）で合わせられる。
- 発射の火は受領済みの `FX-01`、弾を込める腕は受領済みの `PL-A0-RLD` を使う。追加の依頼は要らない。
- 見本は `tools/shotgun_guide.py` で作る。受け取った絵は `assets-raw/W-SG-1.png`（今は見本と同じ下書き）に上書きし、`npm run assets` を実行する。
