"""docs/gemini/ の 依頼書（UNKNOWN-BG.md など）から、スマホで順に渡せるページを out/gemini-page/ に作る。使い方: python3 tools/gemini_page.py"""
import html
import json
import re
from pathlib import Path

from PIL import Image

OUT = Path("out/gemini-page")
HEAD = "ST-00"  # 見出しの背景
# ファイル、見出し、説明、最初から開いておくか。上にある物から頼んでもらう
GROUPS = [("UNKNOWN-BG", "未知へ近づいていく背景", "エリアが進むほど人の物が減り、ふしぎな物が増えます。", True),
          ("EVOLVE", "いま頼む：武器の進化", "エリア3で使います。エリア3の絵と一緒に頼んでください。", True),
          ("AREA2", "つづけて頼む：エリア2　枯れた運河・旧給水区", "上から順に頼みます。途中まででも、できた分から送ってください。", True),
          ("P2-REST", "合間に頼む：エリア1の残りと拠点", "エリア2の合間に、いつでも。", True),
          ("AREA3", "いま頼む：エリア3　ツタの高架・物流倉庫跡", "上から順に頼みます。途中まででも、できた分から送ってください。", True),
          ("AREA4", "いま頼む：エリア4　旧観測所・無線中継塔", "上から順に頼みます。途中まででも、できた分から送ってください。", True),
          ("AREA5", "合間に：放電機と拠点の部屋", "描き直しの2枚です。急ぎません。", True)]
LABEL = {"ST-00": "絵柄の見本", "W-HG-1": "作り替える前の銃", "W-AR-1": "作り替える前の銃", "W-SR-1": "作り替える前の銃", "W-SP-1": "作り替える前の銃", "HB-ROOM-2": "ひとつ前の部屋", **{f"BG-R{a}-{k}": "今の背景" for a in range(2, 6) for k in ("FAR", "MID", "NEAR", "IN", "END")}}  # ほかは「もう出来ている絵」
raw = {p.stem: p for p in Path("assets-raw").iterdir() if p.suffix in (".png", ".jpg")}
e = html.escape
FIX = ("This is not quite right. Read my first message again and redo the whole image. Keep the same art style as the first attached image. "
       "Keep exactly the number of cells, the order and the facing that I asked for. Keep the background one perfectly flat color where I asked for it. "
       "Remove every letter, number, border, shadow and extra object.")


def copy(id_, text, label):
    return f'<button class="copy" data-for="{id_}">{label}</button><textarea id="{id_}" readonly rows="5" aria-label="{label}">{e(text)}</textarea>'


def card(id_, name, refs, ratio, text, checks, also, first):
    label = {**LABEL, "W-SG-1": "作り替える前の銃"} if id_ == "W-SG-2" else LABEL
    multi = f"この順で{len(refs)}枚" if len(refs) > 1 else "この1枚"
    pics = "".join(f'<figure><img src="{r}.jpg" alt="{label.get(r, "もう出来ている絵")}" loading="lazy"><figcaption>{f"{i}枚目　" if len(refs) > 1 else ""}{label.get(r, "もう出来ている絵")}（{r}）</figcaption><button class="save" data-file="{r}.jpg" hidden>画像を保存</button></figure>' for i, r in enumerate(refs, 1))
    more = f"<p>{re.sub('`([^`]+)`', r'<b>\1</b>', e(also))}</p>" if also else ""
    return f'''<details class="job" id="{id_.lower()}"{" open" if first else ""}><summary><span><strong>{e(name)}</strong><small>{id_}・比率 {ratio}</small></span><em></em></summary>
<ol><li><b>新しいチャットに、{multi}を添付</b><div class=pics>{pics}</div>{more}</li>
<li><b>文を貼って送る</b><p>比率を選べるときは <strong>{ratio}</strong>。</p>{copy("txt-" + id_, text, "依頼文をコピー")}</li>
<li><b>できた絵を確かめる</b><ul>{"".join(f"<li>{e(c)}</li>" for c in checks)}</ul><details class="fix"><summary>ちがう絵になったとき</summary><p>同じチャットに、ちがう所をひとこと書き足して送ります。</p>{copy("fix-" + id_, FIX, "直しの文をコピー")}</details></li>
<li><b>元の画質で保存し、Claudeのチャットに送る</b><label><input type="checkbox" id="done-{id_}">送った</label></li></ol></details>'''


known = {a["id"] for a in json.loads(Path("src/data/assets.json").read_text())}
body, used, total = "", [HEAD], 0
for n, (file, title, note, now) in enumerate(GROUPS):
    jobs = re.findall(r"^### \d+\. (\S+?)　([^\n]*)\n\n添付：([^\n]*?)　／　比率：(\S+)\n\n(?:ひとこと：([^\n]*)\n\n)?```text\n(.*?)\n```\n\n確かめるところ：([^\n]*)", Path(f"docs/gemini/{file}.md").read_text(), re.S | re.M)
    left = [j for j in jobs if j[0] not in raw]  # 受け取った絵は、ページから外す
    cards = ""
    for id_, name, att, ratio, also, text, checks in left:
        refs = re.findall("`([^`]+)`", att)
        assert id_ in known and all(r in raw for r in refs), id_
        used += refs
        cards += card(id_, name, refs, ratio, text, [c for c in checks.split("。") if c], also, not body and not cards)
    total += len(left)
    if not left:
        continue
    inner = f"<h2>{title}（{len(left)}枚）</h2><p>{note}</p>{cards}" if now else f'<details class="later"><summary><h2>{title}（{len(left)}枚）</h2><em></em></summary><p>{note}</p>{cards}</details>'
    body += f'<section class="{"" if body else "now"}"><div>{inner}</div></section>'
used = list(dict.fromkeys(["ST-00", *used]))
if not body:
    body = '<section class="now"><div><h2>いま頼む絵はありません</h2><p>頼んだ絵は、すべて受け取りました。次に必要な絵が出たら、このページに並べます。</p></div></section>'

page = """<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Geminiに渡すもの</title>
<meta name="claude:search" content="スマホゲーム『境界外スカベンジャー』の絵をGeminiに頼むためのページ。必要な絵があるとき、添付する見本画像・依頼文のコピー・比率・確かめ方つきで、頼む順に並べてある。送った印を付けられる。プロンプト集・素材チェックリスト。">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#191614);--ink:light-dark(#231a15,#f1e9e2);--sub:light-dark(#66584f,#b9aba0);--band:light-dark(#e2dfda,#2a2522);--card:light-dark(#fff,#1f1b18);--line:light-dark(#c9c2ba,#4a413b);--rust:light-dark(#a5431b,#e07a48);--on:light-dark(#fff,#1d120c)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.7 "Zen Kaku Gothic New","Hiragino Sans","Noto Sans JP",sans-serif;overflow-x:clip}
header{background:#3a2a22 url(ST-00.jpg) 50% 38%/cover;color:#fff}
header div{background:linear-gradient(#0000 20%,#1a100bd9 68%);padding:clamp(130px,30vw,300px) max(5vw,16px) 24px}
h1{font-size:clamp(32px,6vw,50px);line-height:1.1;margin:0 0 10px}header p{margin:0;max-width:36em}
section{padding:32px max(5vw,16px)}section>div{max-width:820px;margin:auto}.now{background:var(--band)}
h2{font-size:25px;line-height:1.25;margin:0 0 6px}h2+p{margin:0 0 6px;color:var(--sub)}p{margin:4px 0 10px}
.job{background:var(--card);border:1px solid var(--line);border-radius:8px;margin-top:12px}
summary{cursor:pointer;min-height:44px}.job>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 16px;list-style:none}
.job>summary::-webkit-details-marker{display:none}.job>summary strong{display:block;font-size:19px;line-height:1.35}small{font-size:14px;color:var(--sub)}
em{font-style:normal;font-size:14px;font-weight:700;color:var(--rust);flex:none}em::after{content:"開く"}[open]>summary>em::after{content:"閉じる"}.later>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;list-style:none}.later>summary::-webkit-details-marker{display:none}.later>p{color:var(--sub)}.sent>summary em::before{content:"送った　"}
ol{margin:0;padding:4px 16px 16px 40px}ol>li{padding:10px 0 6px}ol>li::marker{font-weight:700;color:var(--rust)}ul{margin:4px 0 8px;padding-left:20px}
.pics{display:flex;flex-wrap:wrap;gap:14px;margin-top:8px}figure{margin:0;flex:0 1 300px}img{width:100%;aspect-ratio:16/9;object-fit:contain;display:block;border-radius:4px}figcaption{font-size:14px;margin:4px 0 6px}
button{font:inherit;font-weight:700;min-height:48px;width:100%;border-radius:6px;cursor:pointer;border:2px solid var(--rust);background:none;color:var(--rust)}
.job li>.copy{background:var(--rust);color:var(--on)}.job .fix .copy{background:none;color:var(--rust)}
[hidden]{display:none}:focus-visible{outline:3px solid var(--ink);outline-offset:2px}
textarea{width:100%;margin-top:8px;padding:10px;font:16px/1.5 ui-monospace,monospace;color:var(--sub);background:var(--bg);border:1px solid var(--line);border-radius:6px;resize:vertical}
label{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:4px}input{width:24px;height:24px;accent-color:var(--rust)}
.fix summary{font-weight:700;padding-top:9px}#msg{position:fixed;left:16px;right:16px;bottom:16px;max-width:520px;margin:auto;padding:12px 16px;border-radius:6px;background:var(--ink);color:var(--bg);text-align:center}
</style></head><body>
<header><div><h1>Geminiに渡すもの</h1><p>LEAD</p></div></header>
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
}</script></body></html>""".replace("LEAD", "1枚ごとに、画像を付けて、文を貼って、できた絵をClaudeに送る。上から順に進めてください。" if total else "素材の受け渡しに使うページです。").replace("BODY", body).replace("FILES", str([f"{k}.jpg" for k in used]))
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "index.html").write_text(page)
for k in used:  # 見本は、絵柄が伝わる大きさのJPEGにそろえる
    Image.open(raw[k]).convert("RGB").save(OUT / f"{k}.jpg", quality=92, subsampling=0)
print(total, "件、画像", len(used), "枚")
