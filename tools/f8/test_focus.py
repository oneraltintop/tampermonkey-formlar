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
    assert tab.title()=='[HBYS-F8] Demo',errors
    for key in ('F8','F24'):
        tab.locator('[name=birim]').focus()
        if key=="F24":
            cdp=tab.context.new_cdp_session(tab)
            for kind in ("rawKeyDown","keyUp"):
                cdp.send("Input.dispatchKeyEvent",dict(type=kind,key=key,code=key,windowsVirtualKeyCode=135))
        else:
            tab.keyboard.press(key)
        assert tab.evaluate("document.activeElement.id==='tc' && tc.selectionStart===0 && tc.selectionEnd===4 && tc.value==='1234' && !window.saved"),errors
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
    print("F8 focus, selection, dialog and outpatient guards PASS")
