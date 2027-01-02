# 05 効果音、環境音、曲

## 方針
- 実際の録音を使う。風を切る音、砂利の散り、銃声の低い芯、響きだけは計算で足している。
- 環境音を土台に置く。何もしていなくても、風・遠くの気配・足元の瓦礫が聞こえる。
- 出力の目安（実測、音量80%）：環境音の土台 −30dB、足音 −17dB、銃声 −10dB。

## 曲（BGM）
- **曲はボス戦だけ**で鳴らす。探索中、拠点、ふつうの敵との戦いでは鳴らさず、環境音だけにする（ユーザーの決定）。
- ボスがこちらに気づくと頭から始まり、倒す・倒れる・部屋を出ると消える。一時停止中は小さくこもる。
- 曲は `tools/boss_music.py` が作る（約138BPM、32小節、56秒で繰り返し）。回収車のスピーカーが流す「収集の曲」の節をホ短調にしたもの。旋律と和音は計算で作り、太鼓と金物は下のCC0の録音を使う。戦いの間、スピーカーの曲は止める。
- カエリビトの曲も同じ道具で作る（約158BPM、ハ短調、48秒で繰り返し）。低い鐘と、ガラスを引っかく刻み、獣のうなりを使い、低い節が半音でにじり寄る。
- 大きさは `sound.json` の `bgm.v`。プレイヤーは「音量」の「ボス戦の曲」で変えられる。0にすると、スピーカーの曲に戻る。

## 仕組み
| 役割 | 場所 |
|---|---|
| 元の録音（CC0） | `assets-raw/sound/` |
| 切り出しと重ね方 | `tools/build-audio.py` → `assets/sounds.bin`、`assets/sounds.json` |
| 出来事と音の割り当て | `src/data/sound.json` |
| 再生、響き、音量 | `src/audio/engine.ts` |
| 距離・左右・風・息・鼓動 | `src/audio/soundscape.ts` |

- よく鳴る音は3〜5種類あり、続けて同じ録音は使わない。高さと大きさも毎回わずかに変える。
- 屋外は廃ビルからのはね返り、天井の下は短い響きに切り替わり、風は弱くこもって水滴が聞こえる。
- 銃声の直後は、まわりの音が一瞬遠のく。画面を開いて止まっている間は、全体がこもる。
- 昇降機の発電機、簡易拠点の天幕、ドローンの羽音、犬の足音は、位置と距離が耳で分かる。
- 水に入る音、浅瀬を歩く音、水の流れ、水門のハンドル、放水の前ぶれと落ちる音、息が切れたときのせきも、それぞれ鳴る。
- ワイヤーの巻き取りとフックに掛かる音、動く棚の動き出しと停止も鳴る。
- エリア3の2段目（v0.40.0）：天井で待つカゲバリは、脚をかちかち鳴らす。姿が見える前に、位置と距離が耳で分かる。仕分け機は車輪のうなりと、押し板を引く前の警告音。投げた光り物の音と、ヌケミチの逃げる声もある。
- カエリビト（v0.44.0）は、動きごとに違う前触れの音を持つ。走る前は短いうなりと風、撃つ前は銃を起こす音、爪の前は荒い息、跳ぶ前は低いうなり。膝をつくと結晶が鳴る。遺物には、低いうなりと逆回しの鐘。
- エリアごとに、ときどき聞こえる気配を変える（`sound.json` の `ambient` の `in`）。エリア2は、遠くの蛙、水鳥、配管のうなり。潜んでいるドロハミの泡と、ドロツツキのつぶやきは、位置と距離が耳で分かる。 エリア3は、ツタの葉ずれ、きしむ高架、遠くの倉庫の機械。
- 回収車は、エンジン音と、割れたスピーカーの曲を鳴らし続ける。曲はこのゲームのために作った節で、止まっている間は間延びする。エンジンは発電機の録音、衝突は車の衝突の録音を重ねている。警告音、笛、曲、湯気は計算で作っている。
- 音を差し替えるとき：録音を `assets-raw/sound/` に置き、`tools/build-audio.py` の該当行を直して実行する（ffmpeg と numpy が必要）。

## 出典
すべて CC0 1.0（権利放棄。商用可、表記の義務なし）。npm の `game-sound-effects` 0.2.6 に収録されたものを使った。CC0であることは、この収録元の説明による。使った録音は 211 個。

| 分類 | 作者 | 録音 |
|---|---|---|
| freesound | Freesound の作者（FSD50K のうちCC0と記されたもの） | casing-1、casing-2、casing-3、chicken-1、chicken-2、chicken-3、chicken-4、drip-1、drip-2、drip-4、fridge-1、gasp-1、gasp-2、gasp-3、gate-1、generator-1、generator-2、matchstick-1、traffic-3、wolf_howl-2 |
| impact-sounds | Kenney（kenney.nl） | footstep_concrete_000、footstep_concrete_001、footstep_concrete_002、footstep_concrete_003、footstep_concrete_004、impactBell_heavy_000、impactBell_heavy_001、impactBell_heavy_002、impactBell_heavy_003、impactGlass_heavy_001、impactGlass_light_000、impactGlass_light_002、impactGlass_light_003、impactGlass_medium_000、impactGlass_medium_001、impactGlass_medium_002、impactGlass_medium_003、impactMetal_heavy_001、impactMetal_light_000、impactMetal_light_001、impactMetal_light_002、impactMetal_light_003、impactMetal_light_004、impactMetal_medium_000、impactMetal_medium_001、impactMetal_medium_003、impactMining_000、impactMining_001、impactMining_002、impactMining_003、impactMining_004、impactPlank_medium_000、impactPlank_medium_002、impactPlank_medium_004、impactPlate_heavy_000、impactPlate_heavy_001、impactPlate_heavy_002、impactPlate_heavy_004、impactPlate_light_000、impactPlate_light_001、impactPlate_light_002、impactPlate_light_003、impactPlate_light_004、impactPlate_medium_000、impactPlate_medium_001、impactPlate_medium_003、impactPunch_heavy_000、impactPunch_heavy_001、impactPunch_heavy_002、impactPunch_heavy_003、impactPunch_heavy_004、impactPunch_medium_000、impactPunch_medium_001、impactPunch_medium_002、impactPunch_medium_003、impactPunch_medium_004、impactSoft_heavy_000、impactSoft_heavy_001、impactSoft_heavy_002、impactSoft_heavy_003、impactSoft_heavy_004、impactSoft_medium_001、impactTin_medium_000、impactTin_medium_001、impactTin_medium_002、impactTin_medium_003、impactTin_medium_004、impactWood_heavy_001、impactWood_heavy_002、impactWood_heavy_004、impactWood_light_000、impactWood_light_001、impactWood_light_002、impactWood_medium_000、impactWood_medium_001、impactWood_medium_002、impactWood_medium_004 |
| opengameart | OpenGameArt の作者 | bird-2、bird-4、breath-1、breath-3、bubbles-1、bubbles-2、bubbles-3、bubbles-5、campfire-1、car_crash-1、clang-1、clang-2、clang-3、clang-4、crickets-3、crow-1、dog-1、dog-2、dog-3、dog-4、dog-5、drill-1、drill-3、electric-1、frog-1、frog-2、frog-3、ground_slam-4、gunshot-1、gunshot-2、gunshot-4、hammer-1、hammer-2、hammer-3、hammer-4、hammer-5、heartbeat-1、helicopter-1、helicopter-2、hiss-1、hiss-2、hiss-3、hiss-4、leaves-2、leaves-4、lever-1、lever-2、paper-5、plastic-3、reload-2、reload-3、reload-4、roar-1、roar-2、roar-3、roar-4、roar-5、splash-1、splash-2、splash-3、splash-4、splash-5、squish-1、squish-3、squish-4、squish-5、thunder-1、unlock-4、water_flow-1、water_flow-2、water_flow-3、whoosh-2、whoosh-5、wind-1、wind-2、wind-4、wing_flap-1、wing_flap-2、wrench-2、zipper-1、zombie-2、zombie-4、zombie-5 |
| rpg-audio | Kenney（kenney.nl） | beltHandle1、beltHandle2、chop、cloth1、cloth2、cloth3、cloth4、clothBelt、clothBelt2、creak1、creak2、creak3、drawKnife3、dropLeather、footstep00、footstep01、footstep02、footstep05、footstep07、footstep08、handleCoins、handleCoins2、handleSmallLeather、handleSmallLeather2、knifeSlice、knifeSlice2、metalClick、metalLatch |
| sci-fi-sounds | Kenney（kenney.nl） | lowFrequency_explosion_000 |
| ui-audio | Kenney（kenney.nl） | switch1、switch7 |
