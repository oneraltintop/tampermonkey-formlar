"""Offline Alt+6 tests on a fake outpatient screen."""
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"),args=["--no-sandbox"])
    t=browser.new_page(viewport={"width":1280,"height":720})
    t.set_default_timeout(2500)
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("dialog",lambda d:(errors.append(d.message),d.dismiss()))
    t.route("**/*",lambda r:r.fulfill(content_type="text/html",body="""<meta charset=utf-8>
    <input name="pol.triaj"><span role=tab>Muayene Bilgileri</span><span role=tab>Doktor Notları</span>
    <div class=x-grid><span role=columnheader>Adı Soyadı</span><span role=columnheader>Sevk Tarihi</span>
    <div class=x-grid-row-selected>Demo</div></div>
    <div class=x-grid><span class=x-column-header-text>Kodu</span>
    <span class=x-column-header-text>Tanı Adı</span><span class=x-column-header-text>Tanı Tipi</span></div>
    <button onclick="window.saved=true">Kaydet</button>"""))
    t.goto('https://example.invalid/')
    def start():
        t.add_script_tag(path="form-doldur.app.js")
        t.keyboard.press("Alt+6")
        assert not errors,errors
    start()
    menu=t.locator('#poliklinik-tani-menu')
    buttons=menu.locator('button[aria-pressed]')
    click=lambda text:menu.get_by_text(text,exact=True).click()
    search=menu.get_by_role('searchbox')
    number=menu.get_by_label('Tanı sıra numarası')
    assert buttons.count()==20 and 'J06.9' in buttons.first.inner_text(),errors
    click("Tümünü göster (50)")
    assert buttons.count()==50
    search.fill("ishal")
    assert buttons.count()==1 and "R19.7" in buttons.first.inner_text()
    buttons.first.click()
    click("Sırayı düzenle")
    assert number.is_disabled() and buttons.count()==50
    search.fill("R197")
    buttons.first.click()
    buttons.first.click()
    t.keyboard.press("Enter")
    assert not t.evaluate("window.saved") and menu.is_visible()
    click("Sırayı kaydet")
    assert buttons.count()==20 and '1. R19.7' in buttons.first.inner_text()
    assert not t.evaluate("window.saved")
    t.reload()
    start()
    number.fill("1")
    assert "R19.7" in menu.get_by_role("status").inner_text()
    number.fill("50")
    assert "J06.9" in menu.get_by_role("status").inner_text()
    click("Sırayı düzenle")
    click("Varsayılan sıra")
    click("Vazgeç")
    assert "R19.7" in buttons.first.inner_text()
    click("Sırayı düzenle")
    click("Varsayılan sıra")
    click("Sırayı kaydet")
    assert "J06.9" in buttons.first.inner_text()
    t.keyboard.press("Escape")
    assert not menu.count() and not t.evaluate("window.saved") and not errors,errors
    browser.close()
    print("Alt+6 favorites PASS")
