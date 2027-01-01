# 『境界外スカベンジャー（仮）』ジェミニへの素材注文書

| 項目 | 内容 |
| :--- | :--- |
| 版 | v0.1 |
| 関連文書 | [01 企画書](01_PROPOSAL.md) ／ [02 設計書](02_ARCHITECTURE_DESIGN.md) ／ [03 開発計画書](03_DEVELOPMENT_PLAN.md) |
| 総数 | **150枚**（うちMVPに必要なのはB0とB1の**31枚**。近接武器6枚、両手の近接攻撃3枚、リュックの段階1枚、銃を持つ腕3枚と拾う動き1枚、散弾のアイコン1枚、補強作業服の部品1枚を追加） |

---

## 1. 使い方

**1枚ずつそのまま貼れる完成文は [`gemini/`](gemini/B0.md) にバッチ別でまとめてある**（B0〜B5）。本書はその元になる仕様。

1. **B0から順に**作る。B0の2枚が決まるまで先へ進まない。以後の全画像の基準になる。
2. 下の「共通プロンプト」＋「型の指示」＋各表の「SUBJECT」をつなげてGeminiに渡す。
3. 毎回 `ST-00` を参照画像として添付する。同じキャラクターの続きなら、その `-REF` 画像も添付する。
4. 出てきた画像は加工せず `assets-raw/<アセットID>.png` という名前で保存する。例：`assets-raw/PL-A0-RUN.png`。
5. キー抜き、切り出し、縮小、減色、WebP化は**開発側のツールが行う**。手作業で縮小や背景消しをしなくてよい。

作り直しが多いときは、1枚を完璧にするより、近い1枚を選んで「3番目のコマだけ脚を直して」と修正を頼むほうが安定する。

## 2. 全体ルール

### 2.1 画風
**PS2時代の高精細2Dドット絵**。緻密な描き込みと陰影を持ちながら、縮小してもシルエットで判別できること。

| 項目 | 指定 |
| :--- | :--- |
| 視点 | 真横。遠近をつけない（背景・部屋・立ち絵を除く） |
| 体型 | 人型は主人公に合わせた**2.5頭身**（大きな頭、短い手足）。人型の敵にも `PL-A0-REF` を添付して揃える |
| 大きさ | 動きのシートでは、立ち姿がコマの高さの約80%を占めるように大きく描く |
| 向き | キャラクター、武器、敵は**すべて右向き** |
| 光 | 左上からの弱い環境光で統一。強い逆光は禁止 |
| 輪郭 | 真っ黒の縁取りは禁止。隣の色より暗い色で締める |
| 質感 | 錆び、擦れ、布の継ぎ当て、手書きの札など生活の痕跡 |
| 避ける物 | ツヤのある3D風、アニメ塗り、水彩、ぼかし、過度な彩度、実在の商標やロゴ |

### 2.2 色

| 用途 | 色 |
| :--- | :--- |
| 錆び・土 | `#2A1C18` `#5B3A2A` `#8C5A3A` `#C08A5A` |
| コンクリート・鉄 | `#1E2226` `#3C444A` `#6A747A` `#A3ABA8` |
| 布・軍装 | `#2B2F24` `#4C523A` `#7A7F5C` `#B0AE86` |
| 人の暮らしの光 | `#F2B45A` `#FFE0A0` |
| 未知・結晶 | `#1D3A4A` `#2FA7B5` `#8FF0E6` `#7A5BC0` |

**未知の色（青緑・紫）は、浅層の素材には使わない**。奥へ進むほど混ざる割合を増やす：R1は0%、R2は約5%、R3は約25%、R4は約45%。

### 2.3 背景と透過

Geminiが出す画像の透過は当てにせず、**単色背景で作って後から抜く**。「transparent background」と頼むと、市松模様が絵として描かれることがあるため使わない。

| 記号 | 背景 | 対象 |
| :-- | :--- | :--- |
| **KG** | 緑一色 `#00FF00` | 標準。人物、武器、敵、小物、アイコンなど |
| **KM** | マゼンタ一色 `#FF00FF` | 緑色の物を含む絵 |
| **BK** | 黒一色 `#000000` | 光るエフェクト。明るさを透明度に変換する |
| **OP** | 背景まで描く | 遠景、部屋、地形テクスチャ、キービジュアル |

被写体に背景と近い色を使わない。背景に影、床、模様、グラデーションを描かない。

### 2.4 焼き込み禁止
次の物は**ゲーム側で重ねる**ため、絵に描かない（FXシートを除く）。

- マズルフラッシュ、弾、爆発、煙、火花
- 発光のにじみ、光の筋、地面に落ちる影
- 動きの残像、ぼかし
- 文字、数字、枠線、コマの区切り線、署名

結晶やランプなど光る部分は**明るい色で塗るだけ**にとどめる。

### 2.5 型（シートの割り付け）

「生成サイズ」は注文時の目安で、実際の画素数は多少違ってもよい。**比率とコマ割りだけは守る**。

| 型 | 比率 | コマ（横×縦） | 1コマの形 | 生成サイズ |
| :-- | :-- | :-- | :-- | :--- |
| **S11** | 1:1 | 1 | 正方形 | 1K |
| **G21** | 16:9 | 2 | 横2×縦1 | 2K |
| **S23** | 2:3 | 1 | 縦長 | 1K |
| **S169** | 16:9 | 1 | 横長 | 1K（キービジュアルは2K） |
| **S219** | 21:9 | 1 | 横長 | 2K |
| **G22** | 1:1 | 2×2 | 正方形 | 1K |
| **G32** | 3:2 | 3×2 | 正方形 | 2K |
| **G42** | 16:9 | 4×2 | ほぼ正方形 | 2K |
| **G43** | 4:3 | 4×3 | 正方形 | 2K |
| **G44** | 1:1 | 4×4 | 正方形 | 2K |

- 並び順は**左上から右へ、次に下の段**。コマ番号は0から数える。
- 4×2は等倍なら2:1になるが、その比率は公式の対応一覧にないため16:9で作る。1コマは少し縦長になる。
- 各コマの外周10%は空ける。隣のコマへはみ出さない。
- 同じシート内では、体の大きさと足元の高さを全コマで揃える。
- 右下の隅は空けておく。Geminiアプリの出力にはロゴが入ることがあり、被写体に重なった画像は使えない。

対応比率は[Gemini 3.1 Flash Imageの仕様](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/gemini/3-1-flash-image)で確認した。1K／2Kの指定がない画面では既定のサイズでよい。

## 3. 共通プロンプト

### 3.1 すべてに付ける文

```text
High-detail 2D pixel art in the style of late PS2-era 2D games. Crisp hard-edged pixels,
dense hand-placed detail, rich shading with a limited muted palette (rust brown, concrete gray,
faded olive, warm amber lamp light). Dry, melancholic, lived-in post-apocalyptic mood.
Soft ambient light from the upper left. Darker-hue outlines, never pure black outlines.
No text, no letters, no numbers, no logos, no watermark, no grid lines, no borders,
no drop shadow, no glow bloom, no motion blur, no muzzle flash.
Match the art style, pixel density and palette of the attached style reference.
```

### 3.2 型ごとに加える文

| 型・背景 | 加える文 |
| :--- | :--- |
| G22 | `A sprite sheet of exactly 4 cells arranged 2 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each.` |
| G32 | `A sprite sheet of exactly 6 cells arranged 3 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each.` |
| G42 | `A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject per cell, generous empty margin around each.` |
| G43 | `A sprite sheet of exactly 12 cells arranged 4 columns by 3 rows, evenly spaced, one subject per cell, generous empty margin around each.` |
| G44 | `A sprite sheet of exactly 16 cells arranged 4 columns by 4 rows, evenly spaced, one subject per cell, generous empty margin around each.` |
| 動きのシート | `Strict side view facing right. Same character, same scale and same ground line in every cell. Cells read left to right, top to bottom.` |
| KG | `Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.` |
| KM | `Perfectly flat solid pure magenta #FF00FF background with no shading. No magenta on the subject.` |
| BK | `Pure solid black #000000 background. The effect itself is bright.` （共通文の no glow bloom と no muzzle flash は外す） |
| 横につながる背景 | `Seamlessly tileable horizontally: the left and right edges must match.` |
| 地形テクスチャ | `Seamlessly tileable texture in all four directions, flat front view, even lighting, no single eye-catching feature.` |

主人公（`PL-`）と武器（`W-`）は、装備の違いが分かるよう次の1文を足す。

- 主人公：`FINE DETAIL: use very small pixels, so that the standing character is about 250 pixels tall. Clearly show stitching, seams, buckles, straps, fabric wear and scratches.`
- 武器：`FINE DETAIL: use very small pixels, so that the weapon is about 300 pixels long. Clearly show screws, welds, seams, tape, scratches and worn edges.`

### 3.3 完成例（`PL-A0-ACT`）

```text
[3.1 の共通文]
A sprite sheet of exactly 8 cells arranged 4 columns by 2 rows, evenly spaced, one subject
per cell, generous empty margin around each. Strict side view facing right. Same character,
same scale and same ground line in every cell. Cells read left to right, top to bottom.
Perfectly flat solid pure green #00FF00 background with no shading. No green on the subject.
SUBJECT: the scavenger from the attached reference, WITHOUT ARMS (the arms are separate
sprites; show a clean cloth-covered shoulder), cell 1 idle, cell 2 idle breathing, ... （6章の文を入れる）
```

## 4. ID体系

`分類-対象-部位` で表す。

| 先頭 | 分類 | 例 |
| :--- | :--- | :--- |
| `ST` | 画風の基準 | `ST-00` |
| `PL` | 主人公（防具A0〜A5） | `PL-A0-RUN` |
| `W` | 武器（分類-段階） | `W-HG-1` |
| `EN` ／ `BO` | 敵 ／ ボス | `EN-R1-01` |
| `BG` ／ `TL` | 背景 ／ 地形・小物 | `BG-R1-FAR` |
| `HB` | 拠点 | `HB-BNC` |
| `NP` | NPC立ち絵 | `NP-SIS` |
| `IC` ／ `UI` | 品物アイコン ／ 操作アイコン | `IC-ITM-01` |
| `FX` ／ `KV` | エフェクト ／ キービジュアル | `FX-01` |

R1＝錆びたベッドタウン、R2＝旧重工業プラント、R3＝第3監視区画、R4＝境界のほころび。

## 5. 優先順（バッチ）

| 順 | 目的 | 枚数 | 次へ進む条件 |
| :-- | :--- | --: | :--- |
| **B0** | 画風の確定 | 2 | 2枚を並べて「この絵で全部作る」と決められる |
| **B1** | MVP（縦切り） | 29 | 実機で走る・撃つ・拾う・帰るが違和感なく見える |
| **ML** | 近接武器 | 6 | 5種類を持ち替えて、手と武器がずれない |
| **MM** | 両手の近接攻撃 | 3 | 踏み込んで打つ動きが、武器5種類とも手とずれない |
| **BG** | リュックの段階 | 1 | 5段階が背中で見分けられる（[`gemini/BAG-DOG.md`](gemini/BAG-DOG.md)。同じ文書で、野犬の描き直しも頼む） |
| **B2** | R1の完成と拠点の設備 | 24 | R1を最初からボスまで仮図形なしで遊べる |
| **B3** | R2 | 32 | 同上 |
| **B4** | R3 | 26 | 同上 |
| **B5** | R4と仕上げ | 21 | 仮図形が残っていない |

**B1の途中で一度止める**。`PL-A0` 系4枚と `W-HG-1` ができたら開発側で合成を試し、方式に問題がないと確認してから残りを作る。

## 6. 全アセット一覧

「最終寸法」は加工後のゲーム内サイズ（px）。主人公・武器・敵・ボスの画像は、その**縦横2倍の細かさ**で持つ。シートは1コマの寸法を示す。

### 6.1 画風の基準

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `ST-00` | S169・OP | 参照用 | B0 | side view scene: a lone masked scavenger with a worn backpack stands before a rusted apartment block and dead vending machines, a colossal containment wall far behind in haze, one warm lamp |

### 6.2 主人公

防具1種につき6枚。**先に `-REF` を作り、残り5枚の参照に使う**。`-REF` は装備画面の立ち絵にもなる。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `PL-A0-REF` | S23・KG | 256×384 | B0 | full body, side view facing right, standing: strict side profile, chibi proportions about 2.5 heads tall with a big head, empty hands relaxed at the sides, no walking stick; scavenger in ragged patched work clothes, hood, old gas mask, tattered red scarf, taped boots, small worn backpack (仮称：ボロ作業服) |
| `PL-A1-REF` | S23・KG | 256×384 | B2 | same person, reinforced work suit with scrap-metal knee and shoulder pads, leather straps, better gloves (仮称：補強作業服) |
| `PL-A2-REF` | S23・KG | 256×384 | B3 | same person, light tactical vest over jacket, utility pouches, cleaned gas mask with new filter (仮称：軽装タクティカル) |
| `PL-A3-REF` | S23・KG | 256×384 | B3 | same person, heavy hazmat-style protective suit in faded olive and gray, sealed mask, twin filters, hose to a back unit (仮称：防護服) |
| `PL-A4-REF` | S23・KG | 256×384 | B4 | same person, layered composite armor plates, sealed helmet with narrow visor, mechanical joints at the knees (仮称：複合装甲) |
| `PL-A5-REF` | S23・KG | 256×384 | B5 | same person, powered exoskeleton with exposed actuators and inlaid teal crystal parts, helmet with lit visor, still visibly hand-repaired (仮称：強化外骨格) |

残り5枚は6種とも同じ指示。**A0はB1、A1はB2、A2とA3はB3、A4はB4、A5はB5**。

| ID | 型・背景 | 最終寸法 | SUBJECT（防具ごとに共通） |
| :--- | :--- | :--- | :--- |
| `PL-A{0-5}-RUN` | G32・KG | 160×160 | 6-cell half run cycle WITHOUT ARMS, tracing the poses of a guide sheet. A0は `docs/gemini/RUN.md`、A1〜A5は `PL-A0-RUN` を1枚目、各 `-REF` を2枚目に添付する（文は `docs/gemini/B2.md` 以降）。反対の足の6コマは加工で作る |
| `PL-A{0-5}-ACT` | G42・KG | 160×160 | same, WITHOUT ARMS: cell 1 idle, cell 2 idle breathing, cell 3 jump rising, cell 4 falling, cell 5 landing, cell 6 crouching, cell 7 sliding low on the ground, cell 8 recoiling from a hit |
| `PL-A{0-5}-ROL` | G42・KG | 160×160 | same, WITH ARMS, no weapon: cells 1-4 forward dodge roll, cell 5 reaching forward to interact, cell 6 hanging with one hand raised overhead (do not draw any wire or rope), cell 7 collapsing to knees, cell 8 lying on the ground |
| `PL-A{0-5}-ARM` | G22・KG | 96×96 | only detached arms of this character pointing straight right, no body, no weapon: cell 1 near arm with one-handed pistol grip, cell 2 near arm bent for a two-handed rifle grip, cell 3 far arm with one-handed support, cell 4 far arm reaching forward to hold a rifle barrel |
| `PL-A{0-5}-RLD` | G42・KG | 96×96 | near arm only, reload sequence tracing the poses of a guide sheet: cells 1-2 pulling out a magazine, cells 3-4 empty hand reaching to the belt, cell 5 lifting a new magazine, cell 6 pushing it in, cell 7 pulling a lever, cell 8 the magazine alone. A0は `RELOAD-GUIDE` と `PL-A0-ARM`、A1〜A5は `PL-A0-RLD` と各 `-ARM` を添付する。全武器で共用 |

### 6.3 武器

真横・右向き・銃口は右。**手や腕を描かない**。装備画面用に192×96、キャラクター用に120×60の2寸法を1枚から作る。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `W-HG-1` | S169・KG | 192×96 | B1 | crude pipe pistol made of junk, tape-wrapped grip (仮称：廃材拳銃) |
| `W-HG-2` | S169・KG | 192×96 | B2 | practical custom pistol, machined slide, compact sight, worn finish (仮称：改修拳銃) |
| `W-HG-3` | S169・KG | 192×96 | B5 | hybrid pistol, military frame grown together with teal crystal along the barrel (仮称：晶銃) |
| `W-SG-1` | S169・KG | 192×96 | B2 | homemade pump-action shotgun of water pipes and wood scrap (水道管散弾銃。文と見本は `docs/gemini/SHOTGUN.md`) |
| `W-SG-2` | S169・KG | 192×96 | B4 | pump-action combat shotgun with shell holder and patched stock (仮称：検問散弾銃) |
| `W-SG-3` | S169・KG | 192×96 | B5 | heavy shotgun with a split crystal chamber, black resin reinforcement (仮称：破晶砲) |
| `W-AR-1` | S169・KG | 192×96 | B2 | improvised automatic rifle of mismatched parts, bent magazine (仮称：寄せ集め小銃) |
| `W-AR-2` | S169・KG | 192×96 | B4 | refurbished military assault rifle, rail, foregrip, faded paint (仮称：旧軍小銃) |
| `W-AR-3` | S169・KG | 192×96 | B5 | assault rifle with floating barrel segments held by unknown material (仮称：浮鳴銃) |
| `W-SR-1` | S169・KG | 192×96 | B3 | long hunting rifle with a taped camera lens as scope (仮称：望遠猟銃) |
| `W-SR-2` | S169・KG | 192×96 | B4 | coil-assisted sniper rifle with exposed copper coils and battery pack (仮称：電磁狙撃銃) |
| `W-SR-3` | S169・KG | 192×96 | B5 | railgun, two long rails around a thin line of violet crystal (仮称：境界砲) |
| `W-SP-1` | S169・KG | 192×96 | B3 | odd device built from a microwave emitter and car battery, pistol grip (仮称：電子レンジ銃) |
| `W-SP-2` | S169・KG | 192×96 | B4 | arc projector with ceramic insulators and a caged glass tube (仮称：放電機) |
| `W-SP-3` | S169・KG | 192×96 | B5 | weapon that seems grown rather than built, seamless dark metal, one teal core (仮称：名前のない銃) |

**近接武器**（5種類、各1枚）と、握る腕。貼り付ける文は [`gemini/MELEE.md`](gemini/MELEE.md)。右向き・柄が左・刃は下。段階2以降の絵は、近接武器の進化を作るときに決める。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `W-KN-1` | S169・KG | 192×96 | ML | short knife, about 4 times as long as it is tall: a blade ground from a scrap steel file, cutting edge facing DOWN, chipped edge and grinding marks, small rusty guard, short wooden handle wrapped in dirty cloth tape (仮称：研ぎ直しナイフ) |
| `W-BL-1` | S169・KG | 192×96 | ML | blunt club made of one steel water pipe, about 9 times as long as it is thick, with a heavy threaded pipe joint at the right end, rust stains, dents, the left third wrapped in dirty cloth tape as a grip (仮称：水道管) |
| `W-BD-1` | S169・KG | 192×96 | ML | wide machete cut from a thick car body panel, about 6 times as long as it is tall, single cutting edge facing DOWN, blade gets wider toward the right end, leftover flakes of faded car paint, two rivets, short wooden handle, dark red cloth strip tied at the base of the blade (仮称：板金ナタ) |
| `W-PL-1` | S169・KG | 192×96 | ML | long spear, about 12 times as long as it is tall, thin straight wooden broom pole with a triangular spearhead on the right end cut from a bent road sign plate (no readable sign, only worn faded paint), fixed with wire and tape, short dark red cloth strip under the spearhead, tape grip slightly left of the middle, small metal cap on the left end (仮称：標識の槍) |
| `W-HM-1` | S169・KG | 192×96 | ML | heavy two-handed sledgehammer: a thick long wooden handle, and on the right end a big rough block of broken concrete with bent rebar sticking out, clamped by a rusty steel band with bolts. The block is about half as tall as the whole weapon is long. The left third of the handle is wrapped in dirty cloth tape (仮称：コンクリ大槌) |
| `PL-A0-MLE` | G22・KG | 96×96 | ML | `PL-A0-ARM` と同じ4本の腕で、手だけを握りこぶしにした物 |
| `PL-A0-MSW` | G32・KG | 240×160 | MM | 両手の振り下ろし（水道管・板金ナタ・コンクリ大槌）。文と見本は [`gemini/MELEE-MOTION.md`](gemini/MELEE-MOTION.md) |
| `PL-A0-MSP` | G32・KG | 240×160 | MM | 両手の槍の突き（標識の槍）。文と見本は [`gemini/MELEE-MOTION.md`](gemini/MELEE-MOTION.md) |
| `PL-BAG` | G32・KG | 130×170 | BG | リュックの段階1〜5（1マス目は大きさの基準）。文と見本は [`gemini/BAG-DOG.md`](gemini/BAG-DOG.md) |
| `PL-A0-MKN` | G32・KG | 240×160 | MM | 両手のナイフの突き（研ぎ直しナイフ）。文と見本は [`gemini/MELEE-MOTION.md`](gemini/MELEE-MOTION.md) |
| `PL-A0-LOW` | G42・KG | 96×96 | MM | 銃を下ろして持つ腕（手前4本、奥4本。銃は描かない）。文と見本は [`gemini/CARRY-PICKUP.md`](gemini/CARRY-PICKUP.md) |
| `PL-A0-TWO` | G42・KG | 96×96 | MM | 銃を下ろして両手で持つ腕（立つ1組、走る3組。体と銃は描かない）。文と見本は [`gemini/TWOHAND.md`](gemini/TWOHAND.md) |
| `PL-A0-GRP` | G42・KG | 96×96 | MM | ハンドガンの握りを両手で包んで持つ腕（構え2組、下ろす2組。体と銃は描かない）。文と見本は [`gemini/GRIP.md`](gemini/GRIP.md) |
| `PL-A1-PRT` | G21・KG | 40×40 | MM | 補強作業服の肩当てと膝当て（横2セル）。全部の動きの絵に重ねる。受け取り済み（v0.23.1）。文と見本は [`gemini/SUIT.md`](gemini/SUIT.md) |
| `PL-A0-PCK` | G32・KG | 240×160 | MM | 品を拾う動き（6コマ。銃と品は描かない）。文と見本は [`gemini/CARRY-PICKUP.md`](gemini/CARRY-PICKUP.md) |

### 6.4 敵

全種共通のコマ順：**1待機、2待機、3〜6移動、7攻撃の予備動作、8攻撃**。被弾と消滅はゲーム側で処理する。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `EN-R1-01` | G42・KG | 160×160 | B1 | ordinary lean stray dog, dusty tan-brown fur, worn red collar, realistic animal, not a monster (野犬。変異野犬から描き直し。文は [`gemini/BAG-DOG.md`](gemini/BAG-DOG.md)) |
| `EN-R1-02` | G42・KG | 160×160 | B1 | small rusty hovering security drone with cracked lens and dangling cable (暴走警備ドローン) |
| `EN-R1-03` | G42・KG | 160×160 | B2 | hostile scavenger in a slate-gray hooded raincoat and dust mask holding a crude pipe gun, realistic person (敵対スカベンジャー。文と見本は [`gemini/RAIDER.md`](gemini/RAIDER.md)) |
| `EN-R2-01` | G42・KG | 160×160 | B3 | heavy bipedal security robot, riot shield arm, hazard paint worn away (強化警備ロボ) |
| `EN-R2-02` | G42・KG | 160×160 | B3 | armored scavenger with welded plates and a heavy machine gun (重装スカベンジャー) |
| `EN-R2-03` | G42・KG | 160×160 | B3 | early mutant, hunched, factory uniform fused to skin, one swollen arm, no gore (初期変異体) |
| `EN-R3-01` | G42・KG | 160×160 | B4 | amorphous dark liquid creature with small crystals floating inside (滲み) |
| `EN-R3-02` | G42・KG | 160×160 | B4 | floating cluster of teal crystal shards orbiting an empty center (晶片) |
| `EN-R3-03` | G42・KG | 160×160 | B4 | four-legged beast of translucent crystal, no face, too many joints (晶獣) |
| `EN-R4-01` | G42・KG | 160×160 | B5 | tall thin silhouette that resembles a person only from far away, folded like paper, violet edges (似姿) |

R4の他の敵はR3の3種を色替えして使うため、注文しない。

### 6.5 ボス

`-A` を参照画像として `-B` を作る。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `BO-R1-A` | 1枚・KG | 全長380 | B2 | ordinary driverless Japanese municipal garbage truck, side view, real machine with no face or mouth（回収車。依頼文は [TRUCK.md](gemini/TRUCK.md)） |
| `BO-R1-B` | 1枚・KG | 全長380 | B2 | the same garbage truck after a crash, cab tipped forward, engine exposed |
| `BO-R2-A` | G32・KG | 320×320 | B3 | multi-legged autonomous checkpoint defense machine with a gate-barrier arm and twin cannons: cells 1-2 idle, cells 3-4 walking, cell 5 lowering cannons, cell 6 cannons in firing pose (検問の番人) |
| `BO-R2-B` | G32・KG | 320×320 | B3 | same machine: cell 1 raising the barrier arm, cell 2 slamming it down, cell 3 bracing legs, cell 4 scanning eye open and exposed, cell 5 damaged, cell 6 wrecked |
| `BO-R3-A` | G32・KG | 320×320 | B4 | several observers and their instruments fused into one large crystal mass, dials and lab coats visible inside, solemn, no gore: cells 1-2 idle, cells 3-4 drifting, cell 5 dials turning to one side, cell 6 releasing crystal spikes (観測者) |
| `BO-R3-B` | G32・KG | 320×320 | B4 | same crystal mass: cell 1 folding inward, cell 2 splitting into halves, cell 3 reaching limbs of lenses, cell 4 core exposed, cell 5 fractured, cell 6 dim and still |

### 6.6 背景

すべて横につながる絵にする。**主人公が赤茶色なので、背景は灰色寄りの淡い色にし、鮮やかな橙や茶を避ける**。`FAR` は不透明、`MID` と `NEAR` は上側をキー色で抜く。主人公が見えにくくならないよう、`NEAR` 以外は明暗差を抑える。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `BG-R1-FAR` | S219・OP | 1008×432 | B1 | hazy ochre sky, the inner face of a colossal containment wall filling the horizon, tiny faded apartment blocks |
| `BG-R1-MID` | S219・KG | 1008×432 | B1 | row of abandoned apartment buildings with laundry still on balconies, water tanks, power poles |
| `BG-R1-NEAR` | S219・KG | 1008×432 | B1 | overpass pillars, dead vending machines, a ruined convenience store front, bicycles, lower half only |
| `BG-R1-IN` | S219・OP | 1008×432 | B2 | dim apartment corridor interior, rows of doors, mailboxes, peeling paint |
| `BG-R2-FAR` | S219・OP | 1008×432 | B3 | heavy industrial skyline in yellow-gray smog, cooling towers, chimneys, second containment wall |
| `BG-R2-MID` | S219・KG | 1008×432 | B3 | pipelines, tanks, gantry cranes, military watchtowers |
| `BG-R2-NEAR` | S219・KG | 1008×432 | B3 | checkpoint barriers, sandbags, valves and leaking pipes, lower half only |
| `BG-R2-IN` | S219・OP | 1008×432 | B3 | factory interior, stopped conveyor lines, hanging chains, dead warning lamps |
| `BG-R3-FAR` | S219・OP | 1008×432 | B4 | dark teal sky over a plain, an impossibly large geometric silhouette beyond the horizon, no explanation |
| `BG-R3-MID` | S219・KG | 1008×432 | B4 | observation domes, antenna arrays, buildings half swallowed by crystal |
| `BG-R3-NEAR` | S219・KG | 1008×432 | B4 | broken fences, instrument tripods, crystal growths, lower half only |
| `BG-R3-IN` | S219・OP | 1008×432 | B4 | abandoned research station interior, monitors, paper records, frost-like crystal on walls |
| `BG-R4-FAR` | S219・OP | 1008×432 | B5 | sky with no clear up or down, layers of land folded over each other, violet and teal dusk |
| `BG-R4-MID` | S219・KG | 1008×432 | B5 | fragments of familiar buildings floating at wrong angles, joined by crystal |
| `BG-R4-NEAR` | S219・KG | 1008×432 | B5 | twisted railings, stairs leading nowhere, thin crystal threads, lower half only |

### 6.7 地形・小物

`GND` は地面と壁の中身、`WAL` は通れる場所の奥の壁。`EDG` は縁と足場の部品、`PRP` は飾り。

`EDG` のコマ順（全エリア共通）：**1床の左端、2床の中央A、3床の中央B、4床の右端、5薄い足場の左、6薄い足場の中央、7薄い足場の右、8はしご1区画**。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `TL-R1-GND` | S11・OP | 256×256 | B1 | cracked concrete and packed rubble cross-section |
| `TL-R1-WAL` | S11・OP | 256×256 | B1 | dark stained apartment wall, low contrast |
| `TL-R1-EDG` | G42・KM | 64×64 | B1 | concrete floor edges with weeds, thin rusty scaffold platform, metal ladder |
| `TL-R1-PRP` | G43・KM | 160×160 | B1 | vending machine; bicycle; washing machine; mailbox cluster; street sign without text; plastic chair; garbage bags; potted dead plant; shopping cart; laundry line; phone booth; stacked crates |
| `TL-R2-GND` | S11・OP | 256×256 | B3 | riveted steel plates over concrete, oil stains |
| `TL-R2-WAL` | S11・OP | 256×256 | B3 | dark factory wall with pipes, low contrast |
| `TL-R2-EDG` | G42・KG | 64×64 | B3 | steel floor edges with worn hazard stripes, grated catwalk platform, industrial ladder |
| `TL-R2-PRP` | G43・KG | 160×160 | B3 | oil drum; control panel; valve wheel; tool cabinet; sandbag wall; military crate; broken forklift; gas cylinder rack; warning lamp; helmet on a pole; cable reel; checkpoint booth |
| `TL-R3-GND` | S11・OP | 256×256 | B4 | pale composite panels and frozen soil invaded by thin teal crystal veins |
| `TL-R3-WAL` | S11・OP | 256×256 | B4 | dark laboratory wall with faint crystal frost, low contrast |
| `TL-R3-EDG` | G42・KG | 64×64 | B4 | white composite floor edges cracked by crystal, thin lab walkway platform, aluminum ladder |
| `TL-R3-PRP` | G43・KG | 160×160 | B4 | telescope mount; server rack; sample case; tripod sensor; lab desk; fallen antenna; coat on a hook; cot bed; crystal cluster small; crystal cluster large; whiteboard without writing; oxygen tank |
| `TL-R4-GND` | S11・OP | 256×256 | B5 | compressed layers of concrete, soil, furniture and crystal, twisted together |
| `TL-R4-WAL` | S11・OP | 256×256 | B5 | dark surface that looks like folded wallpaper and stone, low contrast |
| `TL-R4-EDG` | G42・KG | 64×64 | B5 | floor edges of mismatched fragments bound by crystal, floating slab platform, thread-like ladder |
| `TL-R4-PRP` | G43・KG | 160×160 | B5 | door standing alone; upside-down streetlight; frozen clock without numbers; melted vending machine; floating stairs piece; crystal tree; half a car; row of empty chairs; hanging shoes; mirror with no reflection; bent rail; stone sphere |
| `TL-CM-01` | G43・KG | 160×160 | B1 | escape elevator closed; escape elevator open; metal door closed; metal door open; loot crate closed; loot crate open; locker closed; locker open; safe zone marker post; deployed camp with tarp and lamp; camp storage box; control switch |
| `TL-CM-02` | G43・KG | 160×160 | B3 | cracked wall intact; cracked wall broken; grapple anchor ring; narrow duct opening; toxic vent; toxic puddle; radiation hazard barrel; crystal barrier; power generator; card reader; cargo lift platform; blueprint case |

### 6.8 拠点

部屋は横長で、設備を置く中央の壁際と床を空けておく。家具は**単体で**描く。
いまの `HB-STV`・`HB-ANL`・`IC-ITM-04`・`IC-ITM-06` は本番の絵に差し替え済み（v0.19.1）。詳しい依頼文は [LAB-STOVE](gemini/LAB-STOVE.md) と [ACCESSORY](gemini/ACCESSORY.md)。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `HB-ROOM-1` | S219・OP | 840×360 | B1 | interior cutaway of a poor leaking shipping container home, side view, rust, bare bulb, bucket under a leak, mostly empty floor |
| `HB-ROOM-2` | S219・OP | 840×360 | B3 | same container interior, same layout: leaks patched, insulation boards, better wiring, a small rug, mostly empty floor |
| `HB-ROOM-3` | S219・OP | 840×360 | B5 | same container interior, same layout: warm lamps, wood panels, curtains, still humble, mostly empty floor |
| `HB-OUT` | S219・OP | 840×360 | B2 | slum of stacked containers at the foot of a colossal wall at dusk, small warm windows, laundry, steam |
| `HB-BNC` | G22・KG | 160×160 | B1 | workbench in 4 upgrade stages: cardboard box desk; scrap wood bench; steel bench with vise; advanced bench with arm and lamp |
| `HB-BED` | G22・KG | 160×160 | B1 | bed in 4 upgrade stages: torn sleeping bag; mattress on pallets; simple pipe bed; comfortable bed with blanket |
| `HB-PCR` | G22・KG | 160×160 | B1 | radio and PC in 4 upgrade stages: cheap old radio; radio transceiver set; old CRT computer; multi-monitor station with antenna |
| `HB-LCK` | G22・KG | 160×160 | B1 | storage in 4 upgrade stages: cardboard boxes; dented locker; row of lockers; organized industrial shelves |
| `HB-STV` | G22・KG | 160×160 | B2 | cooking area in 4 upgrade stages: portable gas burner; two-burner stove; small kitchen unit; well-equipped kitchen |
| `HB-FRG` | G22・KG | 160×160 | B2 | refrigerator in 4 stages: empty marked spot with a crate; dented mini fridge; old household fridge; large clean fridge |
| `HB-SHW` | G22・KG | 160×160 | B2 | shower in 4 stages: bucket and hose; curtain shower; metal shower booth; clean shower booth with heater |
| `HB-ANL` | G22・KG | 160×160 | B2 | artifact analyzer in 4 stages: empty cable-covered stand; crude scanner from junk; medical-like scanner; advanced analyzer with teal chamber |
| `HB-GDS` | G43・KM | 64×64 | B2 | potted plant; coffee maker; record player; floor lamp; wall clock without numbers; poster of a landscape; string lights; cat-shaped cushion; bookshelf; electric fan; tea kettle; framed photo with a faded image |

設備の1コマ目は初期状態。`FRG`・`SHW`・`ANL` の1コマ目は未購入時の見た目として使う。

小物のID（コマ順）：`gds_plant`、`gds_coffee`、`gds_record`、`gds_lamp`、`gds_clock`、`gds_poster`、`gds_lights`、`gds_cushion`、`gds_books`、`gds_fan`、`gds_kettle`、`gds_photo`。

### 6.9 NPC立ち絵

腰から上、やや右向き。コマ順は共通：**1通常、2笑み、3不機嫌・警戒、4その人らしい特別な表情**。無線・PC越しの2人は、画面のちらつきをゲーム側で重ねる。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `NP-SIS` | G22・KG | 320×320 | B1 | tough junk dealer woman in her forties, rolled sleeves, work apron, short tied hair, cigarette-shaped candy; cell 4 a rare worried look (ジャンク屋の姉御) |
| `NP-OPR` | G22・KG | 320×320 | B2 | young adult radio operator with large headphones, messy hair, tired friendly eyes, oversized jacket; cell 4 serious, hand on the headset (情報屋) |
| `NP-BRK` | G22・KG | 320×320 | B3 | slender black-market broker in an immaculate old suit and half mask, gloves, polite; cell 4 examining something with a loupe (闇ブローカー) |
| `NP-COL` | G22・KG | 320×320 | B4 | eccentric elderly collector, thick glasses, cardigan covered with old badges; cell 4 delighted, nearly in tears (コレクター) |

### 6.10 品物アイコン

型はすべて **G44・KG、最終寸法48×48**。1品を中央に大きく、斜め上から見た形で描く。レアリティの枠と光はゲーム側で付ける。

| ID | 内容 | 順 |
| :--- | :--- | :-- |
| `IC-ITM-01` | 生活廃品 | B1 |
| `IC-ITM-02` | 工業・軍用部品 | B3 |
| `IC-ITM-03` | 未知の物質 | B4 |
| `IC-ITM-04` | アーティファクト | B2 |
| `IC-ITM-05` | 旧時代品・消耗品 | B1 |
| `IC-ITM-06` | アクセサリー | B2 |
| `IC-ITM-07` | 重要品・設計図 | B1 |

散弾のアイコン `IC-AMM-SG`（S11・KG、48×48、1枚に1つ）の文と見本は [`gemini/AMMO.md`](gemini/AMMO.md)。受け取り済み（v0.20.1）。

各シートのSUBJECTは「`16 separate item icons, one per cell, in this order:`」に続けて、下表の英語を番号順に並べる。

**`IC-ITM-01` 生活廃品**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `itm_can` | 空き缶 | crushed empty can |
| 2 | `itm_copper` | 銅線の束 | bundle of copper wire |
| 3 | `itm_battery` | 乾電池 | old dry cell batteries |
| 4 | `itm_wrench` | 錆びたレンチ | rusty wrench |
| 5 | `itm_board` | 古いスマホ基板 | old smartphone circuit board |
| 6 | `itm_lcd` | 割れた液晶 | cracked LCD panel |
| 7 | `itm_screws` | ネジの詰め合わせ | bag of screws and bolts |
| 8 | `itm_umbrella` | 傘の骨 | broken umbrella frame |
| 9 | `itm_bulb` | 電球 | light bulb |
| 10 | `itm_faucet` | 蛇口 | metal faucet |
| 11 | `itm_chain` | 自転車のチェーン | bicycle chain |
| 12 | `itm_clock` | 目覚まし時計 | broken alarm clock without numbers |
| 13 | `itm_cord` | 延長コード | coiled extension cord |
| 14 | `itm_purse` | 小銭入れ | small coin purse |
| 15 | `itm_cloth` | 布の切れ端 | folded cloth scraps |
| 16 | `itm_lighter` | 空のライター | empty lighter |

**`IC-ITM-02` 工業・軍用部品**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `itm_pcb` | 精密基板 | precision circuit board |
| 2 | `itm_connector` | 軍用コネクタ | military cable connector |
| 3 | `itm_plate` | 装甲板の破片 | broken armor plate |
| 4 | `itm_servo` | サーボモーター | servo motor |
| 5 | `itm_lens` | 光学レンズ | optical lens |
| 6 | `itm_spring` | 強化バネ | heavy spring |
| 7 | `itm_cable` | 耐熱ケーブル | heat-resistant cable |
| 8 | `itm_cell` | 小型電池セル | compact power cell |
| 9 | `itm_fin` | 冷却フィン | metal heat sink |
| 10 | `itm_valve` | 圧力弁 | pressure valve |
| 11 | `itm_bearing` | ベアリング | ball bearing |
| 12 | `itm_aramid` | 防弾繊維 | roll of ballistic fabric |
| 13 | `itm_igniter` | 点火装置の残骸 | broken ignition module |
| 14 | `itm_sensor` | センサーユニット | sensor unit |
| 15 | `itm_ingot` | 合金インゴット | alloy ingot |
| 16 | `itm_grease` | 軍用潤滑油 | tin of military grease |

**`IC-ITM-03` 未知の物質**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `itm_glint` | 微光の欠片 | small faintly bright teal shard |
| 2 | `itm_dust` | 結晶粉 | vial of crystal powder |
| 3 | `itm_warped` | 歪んだ鉄片 | iron piece bent into an impossible loop |
| 4 | `itm_resin` | 黒い樹脂 | lump of glossy black resin |
| 5 | `itm_fiber` | 脈打つ繊維 | bundle of vein-like violet fiber |
| 6 | `itm_floatstone` | 浮く小石 | pebble floating above a tray |
| 7 | `itm_core` | 結晶核 | dense teal crystal core |
| 8 | `itm_water` | 反転した水 | jar with water resting at the top |
| 9 | `itm_bone` | 鳴る骨 | hollow flute-like pale bone |
| 10 | `itm_leaf` | 透明な葉 | transparent glass-like leaf |
| 11 | `itm_ember` | 冷えない火種 | small ember in a metal cage |
| 12 | `itm_sphere` | 継ぎ目のない球 | seamless dark metal sphere |
| 13 | `itm_shadow` | 影の染み | flat shadow sealed between glass plates |
| 14 | `itm_purecrystal` | 高純度結晶 | flawless tall crystal |
| 15 | `itm_thread` | 境界の糸 | spool of thin violet thread |
| 16 | `itm_nameless` | 名前のない金属 | ingot of strange iridescent metal |

**`IC-ITM-04` アーティファクト**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `art_unknown_0` | 未鑑定品（C） | small object wrapped in dirty cloth |
| 2 | `art_unknown_1` | 未鑑定品（U） | object in a taped plastic box |
| 3 | `art_unknown_2` | 未鑑定品（R） | object in a padded metal case |
| 4 | `art_unknown_3` | 未鑑定品（E） | object in a sealed lead container |
| 5 | `art_unknown_4` | 未鑑定品（L） | object in a cracked containment capsule with teal light color |
| 6 | `art_compass` | 奥だけを指す方位磁針 | compass with a crystal needle |
| 7 | `art_candle` | 減らない蝋燭 | plain candle with teal flame |
| 8 | `art_bell` | 音のしない鈴 | small bronze bell with no clapper |
| 9 | `art_cube` | 重さの変わる立方体 | dark cube with shifting facets |
| 10 | `art_mirror` | 一秒遅れる鏡 | hand mirror with rippled surface |
| 11 | `art_key` | どの扉にも合う鍵 | key with a blurred, undefined tip |
| 12 | `art_egg` | 温かい石卵 | egg-shaped stone with fine cracks |
| 13 | `art_hourglass` | 横に落ちる砂時計 | hourglass with sand resting on one side |
| 14 | `art_mask` | 内側しかない仮面 | hollow mask seen from inside |
| 15 | `art_tape` | 未来の録音テープ | cassette tape with crystal reels |
| 16 | `art_seed` | 境界の種 | violet seed with fine geometric lines |

**`IC-ITM-05` 旧時代品・消耗品**（1〜8が旧時代品、9〜16が消耗品）

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `rel_handheld` | 携帯ゲーム機 | generic old handheld game console |
| 2 | `rel_bottle` | きれいな空き瓶 | empty glass bottle with a blank clean label |
| 3 | `rel_camera` | フィルムカメラ | old film camera |
| 4 | `rel_cassette` | 音楽テープ | music cassette tape with blank label |
| 5 | `rel_toycar` | ミニカー | small toy car |
| 6 | `rel_watch` | 腕時計 | old wristwatch without numbers |
| 7 | `rel_postcard` | 絵はがき | postcard of a seaside |
| 8 | `rel_plush` | ぬいぐるみ | small worn bear plush |
| 9 | `use_bandage` | 包帯 | roll of bandage |
| 10 | `use_medkit` | 救急キット | small first aid tin |
| 11 | `use_antidote` | 解毒剤 | antidote injector |
| 12 | `use_ration` | 合成食 | gray synthetic ration bar |
| 13 | `use_canfood` | 缶詰 | sealed food can with blank label |
| 14 | `use_water` | 水のボトル | bottle of water |
| 15 | `use_coffee` | 缶コーヒー | small coffee can with blank label |
| 16 | `use_soup` | あり合わせのスープ | mug of hot soup |

**`IC-ITM-06` アクセサリー**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `acc_dogtag` | 誰かの認識票 | blank dog tag |
| 2 | `acc_gloves` | 滑り止め手袋 | grip gloves |
| 3 | `acc_belt` | 弾倉ベルト | magazine belt |
| 4 | `acc_scope` | 折りたたみ照準器 | folding sight |
| 5 | `acc_boots` | 軽い靴底 | pair of light insoles |
| 6 | `acc_charm` | 交通安全のお守り | small cloth amulet without writing |
| 7 | `acc_ring` | 曲がった指輪 | bent metal ring |
| 8 | `acc_filter` | 予備フィルタ | spare mask filter |
| 9 | `acc_wallet` | 分厚い財布 | thick worn wallet |
| 10 | `acc_radio` | 小型受信機 | pocket receiver |
| 11 | `acc_plate` | 胸当て板 | small chest plate |
| 12 | `acc_pendant` | 結晶の首飾り | teal crystal pendant |
| 13 | `acc_needle` | 逆回りの針 | clock hand sealed in glass |
| 14 | `acc_eye` | ガラスの眼 | glass eye |
| 15 | `acc_coil` | 鳴るコイル | small humming copper coil |
| 16 | `acc_fragment` | 境界の破片 | violet shard bound with wire |

**`IC-ITM-07` 重要品・設計図**

| # | ID | 名称 | 英語 |
| --: | :--- | :--- | :--- |
| 1 | `use_campkit` | 簡易拠点キット | folded tarp and lamp camping kit |
| 2 | `key_bp_sg` | 設計図：ショットガン | rolled blueprint with shotgun outline |
| 3 | `key_bp_ar` | 設計図：小銃 | rolled blueprint with rifle outline |
| 4 | `key_bp_sr` | 設計図：狙撃銃 | rolled blueprint with long rifle outline |
| 5 | `key_bp_sp` | 設計図：特殊兵器 | rolled blueprint with odd device outline |
| 6 | `key_slide` | 膝当て（スライディング） | reinforced sliding knee pads |
| 7 | `key_double_jump` | 補助スラスター（2段ジャンプ） | small back thruster |
| 8 | `key_gas` | 防毒フィルタ | large gas mask filter canister |
| 9 | `key_blast` | 爆破ツール | remote demolition tool |
| 10 | `key_grapple` | グラップルワイヤー | wrist grappling hook launcher |
| 11 | `key_rad` | 耐放射線フィルタ | shielded radiation filter |
| 12 | `key_r2_pass` | 第2隔離壁の通行証 | worn blank access card, amber stripe |
| 13 | `key_r3_pass` | 第3隔離壁の通行証 | worn blank access card, teal stripe |
| 14 | `key_bagpart` | 背負子の部品 | backpack frame part |
| 15 | `key_map` | 測量図の断片 | torn survey map piece |
| 16 | `key_log` | 観測記録 | sealed old data recorder |

### 6.11 操作アイコン

ボタンの枠やゲージはCSSで作るため注文しない。**白一色の太い線画**で、色はゲーム側で付ける。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `UI-01` | G44・KG | 64×64 | B1 | 16 bold flat white pictograms, one per cell: crosshair; upward jump arrow; dodge roll figure; reload arrows with magazine; medical cross; hand touching; backpack; map; pause bars; gear; coin; food bowl; water drop; lightning bolt; house; exit door with arrow |
| `UI-02` | G44・KG | 64×64 | B2 | 16 bold flat white pictograms, one per cell: grappling hook; bomb; double upward arrow; sliding figure; gas mask; radiation trefoil; flame; poison droplet with bubbles; crystal; heart; shield; wrench; magnifier over cube; padlock; crossed-out circle; skull |

### 6.12 エフェクト

背景は黒。明るいほど濃く表示される。FX-05だけは煙なので、明るい灰色で描く。

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `FX-01` | G42・BK | 96×96 | B1 | muzzle flashes pointing right: cells 1-2 small pistol, cells 3-4 wide shotgun, cells 5-6 rifle, cells 7-8 teal energy |
| `FX-02` | G42・BK | 96×96 | B1 | impact effects: cells 1-4 yellow sparks on metal growing then fading, cells 5-8 dusty hit burst growing then fading |
| `FX-03` | G42・BK | 96×96 | B2 | 8-frame explosion sequence from flash to fading embers |
| `FX-04` | G42・BK | 96×96 | B4 | 8-frame teal and violet crystal shatter burst |
| `FX-05` | G42・BK | 96×96 | B3 | 8-frame pale gray smoke puff expanding and thinning |
| `FX-06` | G42・BK | 96×96 | B1 | projectiles and pickups: bullet tracer; heavy slug; drone laser bolt; teal orb; violet spike; throwing scrap glow; small pickup sparkle; large pickup light pillar |

### 6.13 キービジュアル

| ID | 型・背景 | 最終寸法 | 順 | SUBJECT |
| :--- | :--- | :--- | :-- | :--- |
| `KV-01` | S169・OP | 960×540 | B5 | the scavenger seen small from behind, standing at an open gate in a colossal wall, beyond it an endless hazy land with shapes too large to understand, empty sky at the upper left for a title |

タイトルロゴは文字の乱れを避けるため、画像生成では作らない。

## 7. 受け入れ基準

納品前に次を見る。**◎は外れたら作り直し**、○は加工や修正で直せることがある。

| | 確認すること |
| :-- | :--- |
| ◎ | コマ数と並びが型どおり |
| ◎ | 右向き、真横（該当するもの） |
| ◎ | `RUN`・`ACT` に腕がない。武器に手がない |
| ◎ | 全コマで同じ人物・同じ機体に見える |
| ◎ | 文字、ロゴ、実在の商品や作品の特徴が入っていない |
| ◎ | 縮小（人物なら高さ120px）しても何か分かる |
| ○ | 背景が一色で、被写体に背景色が混ざっていない |
| ○ | 足元の高さが揃っている |
| ○ | 発光、影、火花が焼き込まれていない |
| ○ | 左右の端がつながる（背景・テクスチャ） |

**うまくいかないとき**
- 腕が消えない：腕を体の後ろに隠した姿で作り、残った部分は開発側で消す。
- 歩きや走りで同じポーズが繰り返される：言葉では直りにくい。正しい脚の形を描いた見本を1枚目に添付し、なぞらせる（`docs/gemini/RUN.md`）。
- コマごとに別人になる：1コマずつS11で作り、毎回 `-REF` を添付する。ファイル名は `PL-A0-RUN_0.png` のように番号を付ける。

## 8. 加工と容量

| 工程 | 内容 |
| :--- | :--- |
| 1 | 型に従って切り出し、背景色を抜き、縁に残った背景色を取り除く |
| 2 | 足元（人物・敵）または中心（アイコン）で位置を揃える |
| 3 | 最終寸法へ縮小し、64色以内に減らす |
| 4 | 最大2048×2048のシートにまとめ、位置情報をJSONにする |
| 5 | WebPにする。スプライトは可逆、背景・部屋・立ち絵は品質80前後 |
| 6 | ID不足、寸法違い、容量超過を一覧にする |

画像全体の見込みは圧縮後**約10.5MB**、上限は**12MB**。音とコードを含むHTML全体では約21MBになる（[設計書§9](02_ARCHITECTURE_DESIGN.md)）。原画の画素数を増やしても最終容量は変わらないので、大きめに作ってよい。
