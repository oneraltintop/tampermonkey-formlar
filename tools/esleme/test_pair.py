"""Run from the repository root with Playwright and Chromium. No network."""
import json
import secrets
import shutil
from playwright.sync_api import sync_playwright

key = secrets.token_hex(32)
serial = 0
pending = None


def send(request):
    global serial, pending
    assert request['headers']['Authorization'] == 'Bearer ' + key
    assert request['url'].startswith('http://127.0.0.1:18477/')
    path = request['url'].split('/')[-1]
    data = request['data']
    assert path in ('status', 'send', 'check')
    assert not data or data in ('100', '200', '300')
    if path == 'send':
        assert pending is None
        pending = data
        serial += 1
    match = path == 'check' and data == pending and request['headers']['X-Serial'] == str(serial)
    live = pending is not None
    if match:
        pending = None
    return dict(status=200, responseText=json.dumps(dict(match=match, live=live, serial=serial)))


with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    def tab(name,n,i):
        t=b.new_page()
        t.expose_function("send",send)
        display="none" if i==0 else "block"
        t.route("**/*",lambda r:r.fulfill(content_type="text/html",body=f'<meta charset="utf-8"><input name="{name}"><input name="kodu" readonly style="display:{display}" value="999"><div class="x-form-item"><label>İşlem No:</label><input readonly name="kodu" value="{n}"></div><button onclick="window.queries++">Sorgula</button>'));t.goto("https://hbys.aydinism.gov.tr/hbys-web/desktop/desktop.html")
        t.evaluate('window.GM_getValue=(k,d)=>k.endsWith("test-key")?window.localTestKey:d;window.queries=0;window.menu=[];window.confirm=()=>true;window.GM_registerMenuCommand=(s,f)=>menu.push(f);window.GM_xmlhttpRequest=x=>x.method==="GET"?x.onload({status:200,responseText:window.src}):send(JSON.parse(JSON.stringify(x))).then(x.onload);true;')
        t.evaluate("s=>{window.src=s}",open("form-doldur.app.js").read()+"\nwindow.api=formDoldurSettings")
        t.evaluate('k=>{window.localTestKey=k}',key)
        t.add_script_tag(content=open("form-doldur.user.js").read())
        return t
    right=tab("pol.triaj",100,0)
    left=tab("acilGelisSekli","",1)
    right.evaluate("""document.body.insertAdjacentHTML('beforeend','<div class=x-grid><span class=x-column-header-text>Kabul</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Adı Soyadı</span><div class="x-grid-row-selected">Demo</div></div>')""")
    left.evaluate("""document.body.insertAdjacentHTML('beforeend','<input name=tcKimlikNo value=11111111111><div class=x-grid><span class=x-column-header-text>Sıra</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Birim</span></div>')""")
    left.evaluate("""()=>{window.after=api.beforeRegistrationSave(document,"Enjeksiyon");window.after();document.querySelector(".x-form-item input").value="200"}""")
    left.wait_for_timeout(1500)
    assert right.evaluate("queries")==0
    left.evaluate("""document.querySelector('.x-grid').insertAdjacentHTML('beforeend','<div class=x-grid-row><span class=x-grid-cell-inner>Enjeksiyon</span><span class=x-grid-cell-inner>12</span></div>')""")
    left.get_by_text("İşlem No gönderildi").wait_for(timeout=4500)
    right.get_by_text("Eşleşmedi").wait_for(timeout=7000)
    left.evaluate("""()=>{document.querySelector(".x-grid-row").remove();const f=document.querySelector(".x-form-item input");f.value="";api.beforeRegistrationSave(document,"Enjeksiyon")();f.value="300";document.querySelector(".x-grid").insertAdjacentHTML("beforeend",'<div class=x-grid-row><span class=x-grid-cell-inner>Enjeksiyon</span><span class=x-grid-cell-inner>13</span></div>')}""")
    left.get_by_text("Gönderim sırasında").wait_for(timeout=3000)
    right.locator('.x-form-item [readonly]').evaluate("e=>e.value='200'")
    right.get_by_text("Başvuru eşleşti").wait_for(timeout=5000)
    assert right.evaluate("queries")==1
    left.evaluate("""()=>{api.beforeRegistrationSave(document,"Enjeksiyon")()}""")
    left.get_by_text("Gönderilmedi").wait_for(timeout=2000)
    right.wait_for_function("window.queries===2", timeout=6500)
    right.locator('.x-form-item [readonly]').evaluate("e=>e.value='300'")
    right.get_by_text("Başvuru eşleşti").wait_for(timeout=6000)
    right.locator('.x-form-item [readonly]').evaluate("e=>e.value='301'")
    right.get_by_text("Başvuru eşleşti").wait_for(state="hidden",timeout=1000)
    assert right.evaluate('queries')==2
    assert serial == 2 and pending is None
    print("PASS")
