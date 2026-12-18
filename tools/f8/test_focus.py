"""Offline Chromium smoke test. Run from repository root."""
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    tab = browser.new_page()
    errors = []
    tab.on('pageerror', lambda error: errors.append(str(error)))
    tab.route('**/*', lambda r:r.fulfill(content_type='text/html',body="""<meta charset=utf-8>
    <title>Demo</title><input name=birim><input name=personel>
    <label for=tc>Kimlik No:</label><input id=tc value=1234><button onclick="window.saved=true">Kaydet</button>"""))
    tab.goto('https://example.invalid/')
    tab.add_script_tag(path='form-doldur.app.js')
    assert tab.title()=='\u2060\u200b\u2060\u2060\u200b\u2060Demo',errors
    tab.evaluate("""() => {
      window.starts=0;
      window.start=()=>{starts++;tc.readOnly=false;tc.value='';tc.focus()};
      document.addEventListener('keydown',e=>{if(e.key==='F7' && e.keyCode===118) start()});
      document.body.insertAdjacentHTML('beforeend','<button id=newbtn onclick="start()">Yeni Kayıt [F7]</button>');
    }""")
    for key in ('F8','F24'):
        tab.evaluate("tc.readOnly=true;tc.value='1234';window.starts=0")
        if key=='F24': tab.evaluate("newbtn.remove()")
        tab.locator('[name=birim]').focus()
        if key=="F24":
            cdp=tab.context.new_cdp_session(tab)
            for kind in ("rawKeyDown","keyUp"):
                cdp.send("Input.dispatchKeyEvent",dict(type=kind,key=key,code=key,windowsVirtualKeyCode=135))
        else:
            tab.keyboard.press(key)
        assert tab.evaluate("document.activeElement.id==='tc' && tc.value==='' && starts===1 && !window.saved"),errors
    tab.evaluate("document.body.insertAdjacentHTML('beforeend','<button id=locked disabled>Yeni Kayıt [F7]</button>')")
    tab.keyboard.press('F8')
    assert tab.evaluate("starts===1 && !window.saved")
    tab.evaluate("locked.remove()")
    tab.evaluate("document.body.insertAdjacentHTML('beforeend','<div role=dialog>Demo</div>')")
    tab.locator('[name=birim]').focus()
    tab.keyboard.press('F8')
    assert tab.evaluate("document.activeElement.name==='birim'")
    tab.evaluate("document.querySelector('[role=dialog]').remove();document.body.insertAdjacentHTML('beforeend','<input name=pol.triaj>')")
    tab.wait_for_function("document.title==='Demo'", timeout=3000)
    tab.keyboard.press('F8')
    assert tab.evaluate("document.activeElement.name==='birim' && !window.saved")
    assert not errors,errors
    browser.close()
    print("F8/F24 new registration, disabled button, dialog and outpatient guards PASS")
