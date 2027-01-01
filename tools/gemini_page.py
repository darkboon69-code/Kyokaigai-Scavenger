"""SUIT.md と FRG-SHW.md と AMMO.md と GRIP.md と ACCESSORY.md と LAB-STOVE.md と TWOHAND.md から、スマホで順に渡せるページを out/gemini-page/ に作る。使い方: python3 tools/gemini_page.py"""
import html
import re
import shutil
from pathlib import Path

from PIL import Image

OUT = Path("out/gemini-page")
IMG = {
    "ST-00": ("assets-raw/ST-00.png", "絵柄の見本"),
    "PL-A1-PRT-DRAFT": ("assets-raw/draft/PL-A1-PRT.png", "肩当てと膝当ての下書き"),
    "SUIT-GUIDE": ("docs/gemini/guide/SUIT-GUIDE.png", "付けたところの見本"),
    "HB-FRG-DRAFT": ("assets-raw/draft/HB-FRG.png", "冷蔵庫の下書き"),
    "HB-SHW-DRAFT": ("assets-raw/draft/HB-SHW.png", "シャワーの下書き"),
    "AMMO-GUIDE": ("docs/gemini/guide/AMMO-GUIDE.png", "形と置き方の下書き"),
    "IC-ITM-01": ("assets-raw/IC-ITM-01.jpg", "今のアイコンの絵"),
    "HB-ANL-DRAFT": ("assets-raw/draft/HB-ANL.png", "解析機の下書き"),
    "HB-STV-DRAFT": ("assets-raw/draft/HB-STV.png", "コンロの下書き"),
    "HB-BNC": ("assets-raw/HB-BNC.jpg", "今の作業台の絵"),
    "TWOHAND-GUIDE": ("docs/gemini/guide/TWOHAND-GUIDE.png", "腕の形と位置の見本"),
    "GRIP-GUIDE": ("docs/gemini/guide/GRIP-GUIDE.png", "腕の形と位置の見本"),
    "PL-A0-TWO": ("assets-raw/PL-A0-TWO.png", "今の腕の絵"),
    "PL-A0-LOW": ("assets-raw/PL-A0-LOW.png", "今の腕の絵"),
}
HEAD = "assets-raw/ST-00.png"  # 見出しの背景
# ID: (名前, 確かめるところ)
INFO = {
    "PL-A1-PRT": ("補強作業服の肩当てと膝当て", ["左に肩当て、右に膝当てが、1つずつある", "体や服、人が描かれていない", "くすんだ鉄の色で、白く光りすぎていない", "文字がなく、はしが切れていない", "背景が緑一色"]),
    "HB-FRG": ("冷蔵庫（4段階）", ["2列2行で、4つとも形がはっきり違う", "高さが、ひざ・腰・頭・頭の順になっている", "扉はすべて閉じている", "紙のメモや扉に文字がない", "足元の高さがそろい、背景が緑一色"]),
    "HB-SHW": ("シャワー（4段階）", ["2列2行で、4つとも形がはっきり違う", "水や湯気、人が描かれていない", "1つ目は木の枠で、すき間も緑一色", "4つ目は、湯沸かしがとなりに付いている", "足元の高さがそろい、背景が緑一色"]),
    "IC-AMM-SG": ("散弾のアイコン", ["赤い筒の散弾が、ちょうど2発ある", "先は平らに折りたたまれ、とがっていない", "下3分の1ほどが、古びた真鍮色", "文字や数字、銃、箱が描かれていない", "はしが切れておらず、背景が緑一色"]),
    "PL-A0-GRP": ("ハンドガンを両手で握る腕", ["8コマとも、見本と同じ位置・曲がり方・太さ", "上の4本は、手の前側に、もう片方の手の指が3本重なっている", "上の4本は、人さし指が1本だけまっすぐ伸びている", "下の4本は、上より暗い色で、手を軽く丸めている", "銃や棒が描かれていない", "体や頭がなく、背景が緑一色"]),
    "IC-ITM-06": ("アクセサリー（16種）", ["4列4行で、16個ある", "順番が、認識票・手袋・弾倉ベルト・照準器…の並び", "文字が描かれていない（お守りと認識票に注意）", "となりの絵とくっついていない"]),
    "HB-ANL": ("解析機（4段階）", ["2列2行で、4つとも形がはっきり違う", "1つ目は、布をかぶった組み立て前の台", "青緑の光は、4つ目の容器と3つ目の小さなランプだけ", "足元の高さがそろい、机の脚のすき間も緑一色"]),
    "HB-STV": ("調理コンロ（4段階）", ["2列2行で、4つとも形がはっきり違う", "1つ目だけ、小さな台に乗ったカセットコンロ", "湯気や煙が描かれていない", "足元の高さがそろい、机の脚のすき間も緑一色"]),
    "IC-ITM-04": ("未鑑定品とアーティファクト（16種）", ["4列4行で、16個ある", "1〜3番目が、布の包み・テープの箱・金属ケース", "文字が描かれていない", "となりの絵とくっついていない"]),
    "PL-A0-TWO": ("銃を下ろして両手で持つ腕", ["8コマとも、見本と同じ位置・曲がり方・太さ", "上の4本は、銃を握った手の形で、人さし指が前の下へ伸びている", "下の4本は、上より暗い色で、手を握っている", "銃や棒が描かれていない", "体や頭がなく、背景が緑一色"]),
}
# 見本のほかに、自分で付ける画像
ALSO = {}
GROUPS = [("補強作業服の部品（1枚）", "この1枚だけで、走りも攻撃もすべての動きに付きます。", "PL-A1-PRT"),
          ("冷蔵庫とシャワー（受け取り済み）", "ゲームに入りました。", "HB-FRG|HB-SHW"),
          ("散弾のアイコン（受け取り済み）", "ゲームに入りました。", "IC-AMM-SG"),
          ("ハンドガンの腕（受け取り済み）", "受け取りました。手の甲が見える腕に替えたので、いまは使わずに保管しています。", "PL-A0-GRP"),
          ("アクセサリー（受け取り済み）", "ゲームに入りました。", "IC-ITM-06"),
          ("拠点の絵（受け取り済み）", "3枚ともゲームに入りました。", "HB-ANL|HB-STV|IC-ITM-04"),
          ("主人公の腕（受け取り済み）", "拳銃を下ろして走る姿に使っています。", "PL-A0-TWO")]
FIX = {
    "IC-AMM-SG": ("弾の形や数が違うとき", "同じチャットにそのまま送ります。",
                  "Compare with the first attached image again. Draw exactly two shotgun shells and nothing else, in the same positions as in the draft. Each one is a short, thick cylinder: a faded brick-red hull with a flat folded star crimp on top, and a worn brass head with a wider rim at the bottom. No pointed bullet tip. Remove every letter, number, marking, shadow and extra object. Keep both shells fully inside the image. Keep the same pixel art style and the perfectly flat pure green #00FF00 background."),
    "PL-A0-GRP": ("指の数がおかしいとき・銃が描かれたとき", "同じチャットにそのまま送ります。",
                  "Compare with the first attached image again. Keep every shoulder, elbow, forearm and hand at exactly the position and angle shown there. In the top row, both hands are clasped on one pistol grip: the back of the near hand, one straight index finger, and exactly three fingers of the other hand wrapped tightly over its front, just below the index finger. No extra fingers, no second wrist, no second sleeve. In the bottom row the arm is clearly darker and the hand is half closed, cupping. Erase every gun, grip and bar. One arm per cell, exactly 8 cells. Keep the pixel art style and the flat green background the same."),
    "PL-A0-TWO": ("腕の形が見本と違うとき・銃が描かれたとき", "同じチャットにそのまま送ります。",
                  "Compare with the first attached image again. Keep every shoulder, elbow, forearm and hand at exactly the position and angle shown there. The four columns are slightly different poses, do not make them identical. Erase every gun and bar. In the top row the hand stays closed as if gripping an invisible pistol grip, index finger straight, pointing forward and down. In the bottom row the arm is clearly darker and the hand is a closed fist, no open hand. One arm per cell, exactly 8 cells. Keep the pixel art style and the flat green background the same."),
}
e = html.escape


def copy(id_, text, label):
    return f'<button class="copy" data-for="{id_}">{label}</button><textarea id="{id_}" readonly rows="5" aria-label="{label}">{e(text)}</textarea>'


def card(id_, refs, ratio, text, first_open):
    name, checks = INFO[id_]
    if refs:
        multi = f"この順で{len(refs)}枚" if len(refs) > 1 else "この1枚"
        pics = "".join(f'<figure><img src="{r}.png" alt="{IMG[r][1]}" loading="lazy"><figcaption>{f"{i}枚目　" if len(refs) > 1 else ""}{IMG[r][1]}</figcaption><button class="save" data-file="{r}.png" hidden>画像を保存</button></figure>' for i, r in enumerate(refs, 1))
        first = f"<li><b>新しいチャットに、{multi}を添付</b><div class=pics>{pics}</div>{f"<p>{ALSO[id_]}</p>" if id_ in ALSO else ""}</li>"
    else:
        first = "<li><b>新しいチャットを開く</b><p>添付する画像はありません。</p></li>"
    fix = ""
    if id_ in FIX:
        t, how, msg = FIX[id_]
        fix = f'<details class="fix"><summary>{t}</summary><p>{how}</p>{copy("fix-" + id_, msg, "直しの文をコピー")}</details>'
    return f'''<details class="job" id="{id_.lower()}"{" open" if first_open else ""}><summary><span><strong>{name}</strong><small>{id_}・比率 {ratio}</small></span><em></em></summary>
<ol>{first}
<li><b>文を貼って送る</b><p>比率を選べるときは <strong>{ratio}</strong>。</p>{copy("txt-" + id_, text, "依頼文をコピー")}</li>
<li><b>できた絵を確かめる</b><ul>{"".join(f"<li>{c}</li>" for c in checks)}</ul>{fix}</li>
<li><b>元の画質で保存し、Claudeのチャットに送る</b><label><input type="checkbox" id="done-{id_}">送った</label></li></ol></details>'''


jobs = {}
for m in re.finditer(r"^### \d+\. (\S+?)(?:　[^\n]*)?\n\n添付：([^\n]*?)　／　比率：(\S+)\n\n```text\n(.*?)\n```", "\n\n".join(Path(f"docs/gemini/{f}.md").read_text() for f in ("SUIT", "FRG-SHW", "AMMO", "GRIP", "ACCESSORY", "LAB-STOVE", "TWOHAND")), re.S | re.M):
    if m[1] in INFO:
        jobs[m[1]] = ([k for k in IMG if f"`{k}`" in m[2]], m[3], m[4])
assert set(jobs) == set(INFO), set(INFO) ^ set(jobs)
jobs = {i: jobs[i] for i in INFO}

body = ""
for title, note, pat in GROUPS:
    now = title == GROUPS[0][0]
    ids = [i for i in jobs if re.match(pat, i)]
    body += f'<section class="{"now" if now else ""}"><div><h2>{title}</h2>{f"<p>{note}</p>" if note else ""}{"".join(card(i, *jobs[i], False) for n, i in enumerate(ids))}</div></section>'

page = """<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Geminiに渡すもの</title>
<meta name="claude:search" content="スマホゲームの拠点に置く冷蔵庫、シャワー、解析機、調理コンロ、散弾と未鑑定品とアクセサリーのアイコン、主人公がハンドガンを両手で握る腕の補強作業服の肩当てと膝当ての素材をGeminiに頼むためのページ。添付する見本画像の保存、依頼文のコピー、比率、できた絵の確かめ方が10枚分、手順で並び、送った印を付けられる。廃墟の街の絵を見出しに使った、プロンプト集・素材チェックリスト。">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#191614);--ink:light-dark(#231a15,#f1e9e2);--sub:light-dark(#66584f,#b9aba0);--band:light-dark(#e2dfda,#2a2522);--card:light-dark(#fff,#1f1b18);--line:light-dark(#c9c2ba,#4a413b);--rust:light-dark(#a5431b,#e07a48);--on:light-dark(#fff,#1d120c)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 "Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",sans-serif;overflow-x:clip}
header{background:#3a2a22 url(ST-00.png) 50% 38%/cover;color:#fff}
header div{background:linear-gradient(#0000 20%,#1a100bd9 68%);padding:clamp(130px,30vw,300px) max(5vw,16px) 24px}
h1{font-size:clamp(32px,6vw,50px);line-height:1.1;margin:0 0 10px}header p{margin:0;max-width:36em}
section{padding:32px max(5vw,16px)}section>div{max-width:820px;margin:auto}.now{background:var(--band)}
h2{font-size:25px;line-height:1.25;margin:0 0 6px}h2+p{margin:0 0 6px;color:var(--sub)}p{margin:4px 0 10px}
.job{background:var(--card);border:1px solid var(--line);border-radius:8px;margin-top:12px}
summary{cursor:pointer;min-height:44px}.job>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;list-style:none}
.job>summary::-webkit-details-marker{display:none}.job>summary strong{display:block;font-size:19px;line-height:1.35}small{font-size:14px;color:var(--sub)}
em{font-style:normal;font-size:14px;font-weight:700;color:var(--rust);flex:none}em::after{content:"開く"}[open]>summary em::after{content:"閉じる"}.sent>summary em::before{content:"送った　"}
ol{margin:0;padding:4px 16px 16px 40px}ol>li{padding:10px 0 6px}ol>li::marker{font-weight:700;color:var(--rust)}ul{margin:4px 0 8px;padding-left:20px}
.pics{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px}figure{margin:0;flex:0 1 300px}img{width:100%;aspect-ratio:16/9;object-fit:contain;display:block;border-radius:4px}figcaption{font-size:14px;margin:4px 0 6px}
button{font:inherit;font-weight:700;min-height:48px;width:100%;border-radius:6px;cursor:pointer;border:2px solid var(--rust);background:none;color:var(--rust)}
.job li>.copy{background:var(--rust);color:var(--on)}.job .fix .copy{background:none;color:var(--rust)}
[hidden]{display:none}:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
textarea{width:100%;margin-top:8px;padding:10px;font:16px/1.5 ui-monospace,monospace;color:var(--sub);background:var(--bg);border:1px solid var(--line);border-radius:6px;resize:vertical}
label{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:4px}input{width:24px;height:24px;accent-color:var(--rust)}
.fix summary{font-weight:700;padding-top:9px}#msg{position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;margin:auto;padding:12px 16px;border-radius:6px;background:var(--ink);color:var(--bg);text-align:center}
</style></head><body>
<header><div><h1>Geminiに渡すもの</h1><p>いま頼む絵は、補強作業服の部品1枚です。その下は、受け取り済みの絵の控えです。</p></div></header>
<main>BODY</main><div id="msg" role="status" hidden></div>
<script>{
const $$=q=>document.querySelectorAll(q),msg=document.getElementById('msg');let timer;
const say=t=>{msg.textContent=t;msg.hidden=false;clearTimeout(timer);timer=setTimeout(()=>msg.hidden=true,3500)};
$$('.copy').forEach(b=>b.addEventListener('click',async()=>{const t=document.getElementById(b.dataset.for);
  try{await navigator.clipboard.writeText(t.value);say('コピーしました。Geminiに貼り付けてください')}
  catch{t.focus();t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}say(ok?'コピーしました。Geminiに貼り付けてください':'文を選びました。長押しして「コピー」を押してください')}}));
$$('[id^=done-]').forEach(c=>{const job=c.closest('.job'),show=()=>job.classList.toggle('sent',c.checked);
  try{c.checked=localStorage.getItem(c.id)==='1'}catch{}
  show();if(c.checked)job.open=false;
  c.addEventListener('change',()=>{show();try{localStorage.setItem(c.id,c.checked?'1':'0')}catch{}})});
const files={};
(async()=>{const d=await window.claude?.use?.('downloads').catch(()=>null);if(!d)return;
  for(const f of FILES)try{const r=await fetch(f);if(r.ok)files[f]=await r.blob()}catch{}
  $$('.save').forEach(b=>{if(!files[b.dataset.file])return;b.hidden=false;b.addEventListener('click',async()=>{
    try{await d.save({filename:b.dataset.file,data:files[b.dataset.file]});say('保存しました')}
    catch(x){if(x?.code!=='declined')say('ここでは保存できません。画像を長押しして保存してください')}})})})();
}</script></body></html>""".replace("BODY", body).replace("FILES", str([f"{k}.png" for k in IMG]))
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "index.html").write_text(page)
for k, (src, _) in IMG.items():
    Image.open(src).save(OUT / f"{k}.png")
shutil.copy(HEAD, OUT / "ST-00.png")
print(len(jobs), "件")
