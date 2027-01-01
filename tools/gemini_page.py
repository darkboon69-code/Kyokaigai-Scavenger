"""TRUCK.md から、スマホで順に渡せるページを out/gemini-page/ に作る。使い方: python3 tools/gemini_page.py"""
import html
import re
import shutil
from pathlib import Path

OUT = Path("out/gemini-page")
IMG = {
    "TRUCK-GUIDE-A": ("docs/gemini/guide/TRUCK-GUIDE-A.png", "形と位置の見本"),
    "ST-00": ("assets-raw/ST-00.png", "画風の見本"),
    "TRUCK-GUIDE-B": ("docs/gemini/guide/TRUCK-GUIDE-B.png", "倒れた運転席とエンジンの見本"),
}
HEAD = "assets-raw/ST-00.png"  # 見出しの背景
# ID: (名前, 確かめるところ)
INFO = {
    "BO-R1-A": ("走る姿", ["真横から見た1台だけで、運転席が右を向いている", "車輪が2つとも真円で、見本と同じ位置と大きさ", "本物のごみ収集車に見え、顔や歯に見える所がない", "人・煙・影・文字がない", "背景も、車の下のすき間も、緑一色"]),
    "BO-R1-B": ("運転席が前へ倒れた姿", ["荷箱と車輪が、1枚目と同じ位置・大きさ・色", "運転席が右へ大きく傾いている", "オレンジ色に光るエンジンが見える", "壁・人・煙・火・影・文字がない", "背景も、車の下のすき間も、緑一色"]),
}
# 見本のほかに、自分で付ける画像
ALSO = {"BO-R1-B": "続けて、できあがった1枚目（走る姿）も付けます。"}
GROUPS = [("まず1枚目", "気に入った絵ができてから、2枚目へ進みます。", "BO-R1-A"), ("次に2枚目", "1枚目の絵を見本に使います。", "BO-R1-B")]
FIX = {
    "BO-R1-A": ("位置がずれたとき・怪物のようになったとき", "同じチャットにそのまま送ります。",
                "Compare with the first attached image again. Keep both wheels, the roof line, the bumper and the rear end exactly where that layout shows them, strict side view, cab on the right. The wheels must be perfect circles. It is an ordinary real garbage truck: remove anything that looks like a face, teeth or a mouth. Remove every person, smoke, shadow and letter. Keep the pixel art style and the flat green background the same, also in the gaps under the truck."),
    "BO-R1-B": ("1枚目と違う車になったとき", "同じチャットにそのまま送ります。",
                "The garbage body, the rear hopper and both wheels must be identical to the finished truck in the second attached image: same position, same size, same colors. Change only the cab, which is tipped forward as in the first image, and the exposed engine with one glowing orange strip. Remove the wall, smoke, fire, shadow and every letter. Keep the flat green background the same, also in the gaps."),
}
e = html.escape


def copy(id_, text, label):
    return f'<button class="copy" data-for="{id_}">{label}</button><textarea id="{id_}" readonly rows="5" aria-label="{label}">{e(text)}</textarea>'


def card(id_, refs, ratio, text, first_open):
    name, checks = INFO[id_]
    if refs:
        multi = "この順で2枚" if len(refs) > 1 else "この1枚"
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
for m in re.finditer(r"^### \d+\. (\S+?)(?:　[^\n]*)?\n\n添付：([^\n]*?)　／　比率：(\S+)\n\n```text\n(.*?)\n```", Path("docs/gemini/TRUCK.md").read_text(), re.S | re.M):
    if m[1] in INFO:
        jobs[m[1]] = ([k for k in IMG if k in m[2]], m[3], m[4])
assert set(jobs) == set(INFO), set(INFO) ^ set(jobs)
jobs = {i: jobs[i] for i in INFO}

body = ""
for title, note, pat in GROUPS:
    now = title.startswith("まず")
    ids = [i for i in jobs if re.match(pat, i)]
    body += f'<section class="{"now" if now else ""}"><div><h2>{title}</h2>{f"<p>{note}</p>" if note else ""}{"".join(card(i, *jobs[i], now and n == 0) for n, i in enumerate(ids))}</div></section>'

page = """<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Geminiに渡すもの</title>
<meta name="claude:search" content="スマホゲームの最初のボス（暴走したごみ収集車）の素材をGeminiに頼むためのページ。添付する見本画像の保存、依頼文のコピー、比率、できた絵の確かめ方が2枚分、手順で並び、送った印を付けられる。廃墟の街の絵を見出しに使った、プロンプト集・素材チェックリスト。">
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
<header><div><h1>Geminiに渡すもの</h1><p>最初のボス「回収車」の絵、2枚です。1枚ごとに新しいチャットで頼みます。画像を付け、文を貼って送るだけです。背景の緑は消さず、スクリーンショットではなく保存した画像を送ってください。</p></div></header>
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
    shutil.copy(src, OUT / f"{k}.png")
shutil.copy(HEAD, OUT / "ST-00.png")
print(len(jobs), "件")
