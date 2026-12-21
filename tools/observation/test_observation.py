"""Check observation preparation against a synthetic HBYS form."""
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

source = Path("form-doldur.app.js").read_text()
source = source.replace("  bindDiagnostics();", "  window.prepareObservation = prepareObservation;\n  bindDiagnostics();", 1)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    page = browser.new_page()
    page.route("**/*", lambda route: route.fulfill(content_type="text/html", body="""
        <meta charset="utf-8">
        <div class="x-grid">
          <span role="columnheader">Adı Soyadı</span><span role="columnheader">Sevk Tarihi</span>
          <div class="x-grid-row-selected">Demo</div>
        </div>
        <section id="form">
          <div class="x-field"><input name="pol.triaj" value="Yeşil" readonly>
            <button class="x-form-trigger" onclick="window.triggers++; colors.hidden=false">Aç</button>
          </div>
          <div id="colors" role="listbox" hidden>
            <button role="option" onclick="document.querySelector('[name=&quot;pol.triaj&quot;]').value='Sarı'; colors.hidden=true">Sarı</button>
          </div>
          <button role="tab" onclick="observation.hidden=false">Acil Bilgileri</button>
          <div id="observation" hidden>
            <label for="check">Gözlem</label>
            <input id="check" type="checkbox" onchange="endDate.disabled=endTime.disabled=!checked">
            <input aria-label="Giriş tarihi" value="31.12.2026" readonly>
            <input aria-label="Giriş saati" value="23:30" readonly>
            <input id="endDate" aria-label="Çıkış tarihi" disabled>
            <input id="endTime" aria-label="Çıkış saati" type="time" disabled>
          </div>
          <button onclick="window.saves++">Kaydet</button>
        </section>
    """))
    page.goto("https://example.invalid/")
    page.add_script_tag(content=source)
    page.evaluate("window.triggers=window.saves=0")
    prepare = """() => prepareObservation({
        doc:document, root:document.querySelector('#form'),
        anchor:document.querySelector('input[name="pol.triaj"]'),
        patientRow:document.querySelector('.x-grid-row-selected'), patientSnapshot:'Demo'
    })"""
    page.evaluate(prepare)
    assert page.locator("#check").is_checked()
    assert page.locator("#endDate").input_value() == "01.01.2027"
    assert page.locator("#endTime").input_value() == "00:30"
    assert page.locator('input[name="pol.triaj"]').input_value() == "Yeşil"
    page.evaluate(prepare)
    assert page.evaluate("triggers===0 && saves===0")
    browser.close()
