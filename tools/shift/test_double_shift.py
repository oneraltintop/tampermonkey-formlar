"""Exercise Double Shift on an outpatient form with Acil Bilgileri open."""
import shutil

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page()
    page.route("**/*", lambda route: route.fulfill(content_type="text/html", body="""
        <meta charset="utf-8">
        <input name="pol.triaj" type="hidden">
        <input name="kodu" readonly value="100">
        <button role="tab">Acil Bilgileri</button>
        <div class="x-grid">
          <span role="columnheader">Adı Soyadı</span><span role="columnheader">Sevk Tarihi</span>
          <span role="columnheader">Kabul</span>
          <button title="Yenile" onclick="patient.textContent='Demo B'">Yenile</button>
          <div id="patient" class="x-grid-row" onclick="
             this.classList.add('x-grid-row-selected'); document.querySelector('[name=kodu]').value='200';
          ">Demo A</div>
        </div>
    """))
    page.goto("https://example.invalid/")
    page.add_script_tag(path="form-doldur.app.js")
    page.keyboard.press("Shift")
    page.keyboard.press("Shift")
    expect(page.locator("#patient")).to_have_class("x-grid-row x-grid-row-selected")
    expect(page.locator('input[name="kodu"]')).to_have_value("200")
    browser.close()
