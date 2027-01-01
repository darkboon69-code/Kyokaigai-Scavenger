# Geminiに渡すもの：回収車（2枚）

| 済 | 順 | ID | 中身 | 添付（この順で） | 比率 |
| :-: | :-: | :--- | :--- | :--- | :-- |
| ✅ | 1 | `BO-R1-A` | 走る姿 | ① [`TRUCK-GUIDE-A`](guide/TRUCK-GUIDE-A.png) ② `ST-00` | 16:9 |
| ✅ | 2 | `BO-R1-B` | 運転席が前へ倒れた姿 | ① [`TRUCK-GUIDE-B`](guide/TRUCK-GUIDE-B.png) ② できた `BO-R1-A` | 16:9 |

- 2枚とも**新しい会話**で頼む。大きいサイズ（2K）を選べるなら選ぶ。
- **1枚目が気に入ってから2枚目へ進む**。2枚目には、できた1枚目を添付する。
- 背景消しや縮小はしない。名前は `BO-R1-A.png` と `BO-R1-B.png`。

2枚とも受領して組み込み済み。作り直すときは、この手順で頼む。

## 貼り付ける文

### 1. BO-R1-A　走る姿

添付：① `TRUCK-GUIDE-A` ② `ST-00`　／　比率：16:9

```text
Edit the FIRST attached image. It is a rough flat layout of a garbage truck for a 2D side view game.

Redraw the whole truck as finished, high-detail 2D pixel art in the style of late PS2-era 2D games, matching the pixel size, palette, line color and light of the SECOND attached image. Take only the style from the second image, not its subject.

It is an ordinary, believable Japanese municipal garbage truck (about 2 tons, cab-over, rear loader) that has been driving around with nobody inside for years. It is a real machine. No face, no teeth, no mouth, no eyes, no monster parts, no weapons, no spikes.

POSITION AND SIZE ARE THE MOST IMPORTANT THING. Keep these exactly where the first image shows them:
- strict side view, the cab and headlight on the RIGHT, the loading hopper on the LEFT
- both wheels: same centers, same size, perfectly round, standing on the same ground line
- the roof line, the front bumper, the rear end, and the gap between the cab and the body

PARTS:
- cab: faded cream upper half, faded dull blue-gray lower half, cracked and dirty windows, empty dark interior, one door, side mirror, steel bumper, one weak warm headlight
- on the cab roof: an amber warning lamp and two old gray horn loudspeakers, one of them broken
- body: big ribbed steel garbage box, faded cream with a dull blue-gray band along the bottom, dents, rust streaks, patched plates
- rear: dull blue-gray hopper with a dark open loading mouth, a steel packing blade inside, yellow and black hazard stripes on the lower edge
- underneath: chassis, battery box, side guard, hanging wires, mud
- wheels: worn black tires, gray steel rims with bolts

Very small pixels, hard edges, dense hand-placed detail: rivets, scratches, chipped paint, grime. Darker-hue outlines, never pure black.
One truck only. No driver, no people, no garbage bags on the ground, no smoke, no dust, no shadow under the truck, no glow, no blur, no text, no letters, no numbers, no license plate text, no logo.
Nothing teal, nothing violet, no green on the truck.
Perfectly flat solid pure green #00FF00 background, also in the gaps under the truck and between the cab and the body.
Aspect ratio 16:9.
```

### 2. BO-R1-B　運転席が前へ倒れた姿

添付：① `TRUCK-GUIDE-B` ② できた `BO-R1-A`　／　比率：16:9

```text
The SECOND attached image is the finished garbage truck. Draw exactly the same truck again, after it has crashed into a wall.

The FIRST attached image is a rough layout that shows the new pose: the whole cab has tipped FORWARD around its lower front corner, like a real cab-over truck opened for engine repair, and the engine behind it is now exposed.

Everything except the cab must stay exactly as in the SECOND image: the same garbage body, the same rear hopper, the same two wheels at the same centers and the same size, the same ground line, the same colors and the same pixel art style.

Take these from the FIRST image:
- the angle and the position of the tipped cab
- the position of the engine, in the space where the cab used to be

NEW PARTS:
- the exposed engine: a dark, oily steel diesel engine block with pipes, hoses, a belt wheel and a fan, and one glowing hot orange strip, so that players see at once that this is the weak point
- the cab: dented front, bent bumper, one dead headlight, the same amber lamp and loudspeakers still on its roof

It is a real machine. No face, no teeth, no mouth, no monster parts.
One truck only. No people, no wall, no smoke, no steam, no fire, no sparks, no flying parts, no shadow, no glow around the truck, no blur, no text, no letters, no numbers, no logo.
Nothing teal, nothing violet, no green on the truck.
Perfectly flat solid pure green #00FF00 background, also in the gaps under the truck and around the engine.
Aspect ratio 16:9.
```

## できた絵の確かめ方

- 真横から見た1台だけで、運転席が右を向いている
- 車輪が2つとも真円で、見本と同じ位置と大きさ
- 顔や歯に見える所がなく、本物のごみ収集車に見える
- 人、煙、影、文字がない
- 背景も、車の下のすき間も、緑一色
- 2枚目は、荷箱と車輪が1枚目と同じで、オレンジ色に光るエンジンが見える

## ゲームでの使い方

- ゲームでは全長約380px、高さ約160px。車輪は絵から切り出して回すので、真円で描いてもらう。煙、湯気、土ぼこり、飛ぶくずはゲーム側で出す。残骸は2枚目を暗くして使う。
- 位置がずれても、`tools/asset-recipe.json` の `truck`（`at`・`scale`・`wheels`・`radius`）で合わせられる。
- 見本は `tools/truck_guide.py` で作る。受け取った絵は `assets-raw/` へ上書きし、`npm run assets` を実行する。
