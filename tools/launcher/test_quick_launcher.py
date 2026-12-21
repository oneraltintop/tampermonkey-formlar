"""Check quick-launcher navigation on a synthetic outpatient screen."""
import shutil
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page()
    page.route("**/*", lambda route: route.fulfill(content_type="text/html", body="""<meta charset=utf-8><input name="pol.triaj">
        <span role="tab">Muayene Bilgileri</span><span role="tab">Doktor Notları</span>
        <span role="tab">Hizmet Listesi</span><label for="macro">Makro Kodu</label><input id="macro">
        <div class="x-grid"><span role="columnheader">Adı Soyadı</span><span role="columnheader">Sevk Tarihi</span>
        <div class="x-grid-row-selected">Demo</div></div>
        <div class="x-grid"><span class="x-column-header-text">Kodu</span>
        <span class="x-column-header-text">Tanı Adı</span><span class="x-column-header-text">Tanı Tipi</span></div>
        <button onclick="window.accepted = true">Kabul</button>"""))
    page.goto("https://example.invalid/")
    page.add_script_tag(path="form-doldur.app.js")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    launcher = page.locator("#poliklinik-hizli-secici")
    expect(launcher.locator("button")).to_have_text(["1Makro→", "2Tanı→"])
    page.keyboard.press("3")
    expect(launcher).to_be_visible()
    assert not page.evaluate("window.accepted")
    page.keyboard.press("ArrowRight")
    expect(page.locator("#poliklinik-makro-menu")).to_be_visible()
    page.keyboard.press("ArrowLeft")
    expect(launcher.locator(".fd-sd-focus")).to_contain_text("Makro")
    page.keyboard.press("2")
    expect(page.locator("#poliklinik-tani-menu")).to_be_visible()
    page.keyboard.press("ArrowLeft")
    expect(launcher.locator(".fd-sd-focus")).to_contain_text("Tanı")
    page.keyboard.press("1")
    expect(page.locator("#poliklinik-makro-menu")).to_be_visible()
    assert not page.evaluate("window.accepted")
    browser.close()
