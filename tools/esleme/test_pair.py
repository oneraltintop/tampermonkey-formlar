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
    assert not data or data in ('0', '100', '200', '300')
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
        install(t)
        return t
    def install(t):
        t.evaluate('window.GM_getValue=(k,d)=>k.endsWith("test-key")?window.localTestKey:d;window.queries=0;window.menu=[];window.confirm=()=>true;window.GM_registerMenuCommand=(s,f)=>{menu.push(f);menu[s]=f};window.GM_xmlhttpRequest=x=>x.method==="GET"?x.onload({status:200,responseText:window.src}):send(JSON.parse(JSON.stringify(x))).then(x.onload);true;')
        t.evaluate("s=>{window.src=s}",open("form-doldur.app.js").read()+"\nwindow.api=formDoldurSettings")
        t.evaluate('k=>{window.localTestKey=k}',key)
        t.evaluate("""document.addEventListener('click',e=>{
          if(!e.target.closest('button[onclick]')) return;
          const grid=document.querySelector('.x-grid');
          if(grid){grid.setAttribute('aria-busy','true');setTimeout(()=>grid.removeAttribute('aria-busy'),180)}
        },true)""")
        t.add_script_tag(content=open("form-doldur.user.js").read())
        return t
    right=tab("pol.triaj",100,0)
    right.get_by_text("Poliklinik · EXE bağlı · Bildirim bekleniyor").wait_for(timeout=4500)
    right.evaluate("window.alert=s=>window.diag=s")
    right.evaluate("menu['Eşleme durumunu göster']()")
    assert right.evaluate("diag.includes('EXE bağlı') && diag.includes('Hasta listesi tanınmadı') && queries===0")
    assert pending is None
    print("Idle status and diagnostic PASS")
    def resumed(token):
        right.evaluate("n=>sessionStorage.setItem('form-doldur:pol-reload',n)",token)
    left=tab("acilGelisSekli","",1)
    right.evaluate("""document.body.insertAdjacentHTML('beforeend','<div class=x-grid><span class=x-column-header-text>Kabul</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Adı Soyadı</span><div class="x-grid-row x-grid-row-selected"><span role=gridcell>Demo</span></div></div>')""")
    left.evaluate("""document.body.insertAdjacentHTML('beforeend','<input name=tcKimlikNo value=11111111111><div class=x-grid><span class=x-column-header-text>Sıra</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Birim</span></div>')""")
    left.evaluate("""()=>{window.after=api.beforeRegistrationSave(document,"Enjeksiyon");window.after();document.querySelector(".x-form-item input").value="200"}""")
    left.wait_for_timeout(1500)
    assert right.evaluate("queries")==0
    left.evaluate("""document.querySelector('.x-grid').insertAdjacentHTML('beforeend','<div class=x-grid-row><span class=x-grid-cell-inner>Enjeksiyon</span><span class=x-grid-cell-inner>12</span></div>')""")
    left.get_by_text("Seçim bildirimi gönderildi").wait_for(timeout=4500)
    assert pending=="0"
    right.wait_for_function("performance.getEntriesByType('navigation')[0].type==='reload'",timeout=6500)
    install(right)
    right.evaluate("""document.body.insertAdjacentHTML('beforeend','<div class=x-grid><span class=x-column-header-text>Kabul</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Adı Soyadı</span><div class="x-grid-row x-grid-row-selected"><span role=gridcell>Demo</span></div></div>')""")
    right.evaluate("""() => {
      document.querySelector(".x-form-item input").value="";
      window.picks=0;
      document.querySelector(".x-grid-row").onclick=()=>window.picks++;
    }""")
    right.get_by_text("İlk satır seçildi").wait_for(timeout=12000)
    assert right.evaluate("queries===1 && picks===1") and pending is None
    assert not right.get_by_role("button",name="Alt+4 işlemini incele").count()
    print("F5 + Shift selection without encounter number PASS")

    # Compatibility with older registration senders.
    # Mixed admission states. Do not submit clinical data from a matching event.
    right.evaluate("""() => {
      window.reviews=[]; window.errors=[]; window.accepts=0;
      window.alert=s=>errors.push(s);
      window.confirm=s=>{reviews.push(s);return false};
      document.querySelector('.x-grid').innerHTML = `
        <table><thead><tr><th role=columnheader>SN</th>
        <th role=columnheader>Kabul</th><th role=columnheader>Sevk Tarihi</th>
        <th role=columnheader>Adı Soyadı</th></tr></thead><tbody>
        <tr class=x-grid-row><td><span class=x-grid-cell-inner>1</span></td>
        <td><span class=bullet-green>●</span></td><td>1</td><td>Demo A</td></tr>
        <tr class=x-grid-row><td><span class=x-grid-cell-inner>2</span></td>
        <td><span class=bullet-red>●</span></td><td>1</td><td>Demo B</td></tr>
        </tbody></table>
        <label for=unit>Birim</label><input id=unit value=Enjeksiyon readonly>
        <span role=tab>Muayene Bilgileri</span><span role=tab>Doktor Notları</span>
        <button onclick="window.accepts++">Kabul</button>`;
      window.pick = i => {
        document.querySelectorAll('tbody tr').forEach((row,k)=>row.classList.toggle('x-grid-row-selected',k===i));
        document.querySelector('.x-form-item input').value = i===0?'200':'100';
      };
      document.querySelectorAll('tbody tr').forEach((row,i)=>row.onclick=()=>pick(i));
      document.querySelector('.bullet-green').className='bullet-red';
      document.querySelectorAll('.bullet-red')[1].className='bullet-green';
      pick(1);
      document.body.insertAdjacentHTML('beforeend','<div id=other class=x-mask style="position:fixed;bottom:0;right:0;width:20px;height:20px"></div>');
    }""")
    right.bring_to_front()
    pending='0'
    resumed(serial+1)
    serial+=1
    review=right.get_by_role("button",name="Alt+4 işlemini incele")
    waiting=right.get_by_role("button",name="Alt+4 bekliyor · Panel yükleniyor")
    waiting.wait_for(timeout=8500)
    assert waiting.is_disabled() and right.evaluate("accepts===0 && document.querySelector('.x-form-item input').value==='200'")
    right.evaluate("document.querySelector('#other').remove()")
    right.wait_for_function("reviews.length===1",timeout=4000)
    assert right.evaluate("accepts===0 && reviews[0].includes('Hasta eşleştirilmedi')")
    assert right.evaluate("errors")==[],right.evaluate("errors")
    assert right.evaluate("reviews.length===1 && reviews[0].includes('Z54') && reviews[0].includes('Taburcu')")
    assert right.evaluate("accepts")==0
    right.evaluate("pick(0)")
    pending='200'
    resumed(serial+1)
    serial+=1
    right.evaluate("document.querySelector('.bullet-red').className='bullet-green'")
    right.get_by_text("Kabul edilmiş, atlandı").wait_for(timeout=7000)
    assert not review.count()
    right.evaluate("document.querySelectorAll('.bullet-green').forEach(e=>e.className='bullet-red')")
    pending='100'
    resumed(serial+1)
    serial+=1
    right.get_by_text("Eşleşmedi").wait_for(timeout=7000)
    assert right.evaluate("accepts===0 && document.querySelector('.x-form-item input').value==='200'")
    right.locator("tbody tr").nth(1).click()
    review.wait_for(timeout=5000)
    right.evaluate("pick(0)")
    review.wait_for(state="detached",timeout=1000)
    assert right.evaluate("accepts===0 && reviews.length===1")
    print("Admission selection and review PASS")

    # Exercise the approved flow entirely inside the fake HBYS page.
    right.evaluate("""() => {
      pick(0);
      window.saves=0;
      window.confirm=s=>{reviews.push(s);return true};
      document.querySelector('[role=tab]').classList.add('active');
      document.body.insertAdjacentHTML('beforeend', `
        <div role=row><span role=gridcell>Z54</span></div>
        <textarea name=sikayet></textarea>
        <span role=tab>Çıkış Bilgileri</span>
        <input name=cikisSekli value="Haliyle Çıkış/Taburcu">
        <button id=save hidden onclick="window.saves++">Kaydet</button>`);
      document.querySelector('.x-grid button').onclick = function(){
        window.accepts++;
        this.hidden=true;
        document.querySelector('#save').hidden=false;
      };
    }""")
    pending='200'
    resumed(serial+1)
    serial+=1
    review.wait_for(timeout=7000)
    review.click(timeout=3000)
    right.wait_for_function("saves===1 || errors.length",timeout=6000)
    assert right.evaluate("errors")==[],right.evaluate("errors")
    assert right.evaluate("accepts===1 && saves===1 && reviews.length===2")
    assert right.locator("textarea").input_value()=="Enjeksiyon yapıldı"
    print("Approved flow PASS")

    # Nested wrappers and an offscreen mask must not keep the list busy.
    right.evaluate("""() => {
      const grid=document.querySelector('.x-grid');
      const outer=document.createElement('div');
      outer.className='x-grid-panel';
      outer.setAttribute('aria-modal','true');
      grid.before(outer);
      outer.append(grid);
      grid.insertAdjacentHTML('beforeend','<button onclick="window.refreshes++"><span class=x-tbar-refresh>↻</span></button>');
      window.refreshes=0;
      document.querySelector('button[onclick="window.queries++"]').remove();
      document.body.insertAdjacentHTML('beforeend','<div class=x-mask style="position:absolute;left:-3000px">Loading</div><div id=warning role=alertdialog>Warning</div>');
      document.activeElement.blur();
    }""")
    pending='100'
    resumed(serial+1)
    serial+=1
    right.get_by_text("Açık pencere veya uyarı var").wait_for(timeout=5500)
    assert right.evaluate("refreshes===0")
    right.evaluate('''() => {
      document.querySelector('#warning').remove();
      document.body.insertAdjacentHTML('beforeend','<div id=cover class=x-mask style="position:fixed;inset:0"></div>');
    }''')
    right.get_by_text("Hasta listesi örtülü").wait_for(timeout=4000)
    assert right.evaluate("refreshes===0")
    # Overlap only the edge, with another mask behind the grid.
    right.evaluate("""() => {
      const grid=document.querySelector('.x-grid');
      const r=grid.getBoundingClientRect();
      document.querySelector('#cover').style.cssText='position:fixed;left:'+(r.right-1)+'px;top:'+r.top+'px;width:20px;height:20px';
      grid.insertAdjacentHTML('beforeend','<div class=x-mask style="position:fixed;inset:0;z-index:-1"></div>');
    }""")
    right.get_by_text("Eşleşmedi").wait_for(timeout=7000)
    assert right.evaluate("refreshes===1 && saves===1 && accepts===1")
    print("Nested grid, alert guard and F5 resume PASS")

    right.locator("textarea").fill("demo")
    right.locator("textarea").blur()
    serial+=1
    right.get_by_text("Düzenleme var").wait_for(timeout=6000)
    assert right.locator("textarea").input_value()=="demo"
    print("Edit guard PASS")

    # Manual F5 during the interaction cooldown must not trigger another reload.
    right.keyboard.press("Escape")
    serial+=1
    right.get_by_text("Kullanıcı işlemi bekleniyor").wait_for(timeout=2500)
    assert right.evaluate("sessionStorage.getItem('form-doldur:pol-reload')")==str(serial)
    right.reload()
    install(right)
    right.evaluate("""document.body.insertAdjacentHTML('beforeend','<div class=x-grid><span class=x-column-header-text>Kabul</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Adı Soyadı</span><div class="x-grid-row"><span role=gridcell>Demo</span></div></div>')""")
    right.evaluate("""() => {
      window.picks=0;
      const no=document.querySelector(".x-form-item input"); no.value="";
      const row=document.querySelector('.x-grid-row');
      row.onclick=()=>{window.picks++;no.value="100";row.classList.add('x-grid-row-selected')};
    }""")
    right.get_by_text("Başvuru eşleşti").wait_for(timeout=7000)
    assert right.evaluate("picks===1 && queries===1")
    print("Manual reload during interaction PASS")

    # A reverted draft and filter-only changes must not latch the F5 guard.
    right.evaluate("""() => {
      window.oldDoc=true;
      document.body.insertAdjacentHTML('beforeend','<div class=x-form-dirty><input type=search></div><div class=x-form-dirty><input readonly value=demo></div><textarea>initial</textarea>');
    }""")
    right.locator("input[type=search]").fill("filter")
    right.locator("textarea").fill("draft")
    right.locator("textarea").blur()
    pending="0"
    serial+=1
    right.get_by_text("Form alanı değişti").wait_for(timeout=6500)
    assert right.evaluate("oldDoc")
    right.locator("textarea").fill("initial")
    right.locator("textarea").blur()
    right.wait_for_function("!window.oldDoc",timeout=6500)
    print("Automatic reload after undo with dirty search filter PASS")

    install(right)
    right.evaluate("""() => {
      window.oldDoc=true;
      window.confirm=()=>false;
      document.body.insertAdjacentHTML('beforeend','<div class=x-grid><span class=x-column-header-text>Kabul</span><span class=x-column-header-text>Sevk Tarihi</span><span class=x-column-header-text>Adı Soyadı</span></div><div class=x-form-dirty><input readonly role=combobox></div>');
    }""")
    serial+=1
    resume=right.get_by_role("button",name="Yenilemeyi incele")
    resume.wait_for(timeout=5500)
    resume.click()
    right.wait_for_timeout(2000)
    assert right.evaluate("oldDoc && queries===0")
    right.evaluate("window.confirm=()=>true")
    resume.click(timeout=3500)
    right.wait_for_function("!window.oldDoc",timeout=4500)
    print("Dirty combo: explicit reload and cancellation PASS")
