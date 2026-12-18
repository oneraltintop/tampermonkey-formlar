"""Offline regression: the application must not connect the two profiles."""
import shutil
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

app = Path("form-doldur.app.js").read_text()
loader = Path("form-doldur.user.js").read_text()
assert all(s not in app + loader for s in (
    "matchBridge", "beforeRegistrationSave", "reviewPair", "location.reload",
    "127.0.0.1", "link-test-key", "pol-reload",
))
old = subprocess.check_output(["git", "show", "3f7a187:form-doldur.user.js"], text=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("chromium"), args=["--no-sandbox"])
    for script in (loader, old):
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.fulfill(content_type="text/html", body="""
          <input name="pol.triaj"><input readonly name="kodu" value="100">
          <button onclick="window.clicks++">Sorgula</button>
          <button onclick="window.clicks++">Kabul</button>"""))
        page.goto("https://hbys.aydinism.gov.tr/hbys-web/desktop/desktop.html")
        page.evaluate("""src => {
          window.menus=[]; window.calls=[]; window.clicks=0;
          window.GM_getValue=(key,d)=>key.endsWith('test-key')?'a'.repeat(64):d;
          window.GM_registerMenuCommand=label=>menus.push(label);
          window.GM_xmlhttpRequest=req=>{
            if(req.method==='GET') req.onload({status:200,responseText:src});
            else calls.push(req.method);
          };
        }""", app)
        page.add_script_tag(content=script)
        page.keyboard.press("Control+Alt+1")
        page.wait_for_timeout(2800)
        assert not errors, errors
        assert page.locator("#a101-form-doldur").count()
        assert page.evaluate("!calls.length && !clicks && !menus.some(m=>m.includes('eşleme'))")
        if script == loader:
            assert page.evaluate("menus.length===2")
        page.close()
    browser.close()
print("No profile traffic or automatic actions with either loader PASS")
