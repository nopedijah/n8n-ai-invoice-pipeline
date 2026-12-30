from pathlib import Path
from playwright.sync_api import sync_playwright

assets=Path(__file__).resolve().parents[1]/'assets'
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    for src in sorted((assets/'src').glob('*.html')):
        scale=1.6 if src.name.startswith('portfolio') else 1
        page=browser.new_page(viewport=dict(width=1000,height=750),device_scale_factor=scale)
        page.goto(src.as_uri())
        assert page.evaluate("""() => [...document.querySelectorAll('main *')].every(el=>{
          const r=el.getBoundingClientRect();
          return r.left>=0 && r.right<=1000 && r.top>=0 && r.bottom<=750;
        })"""),src
        page.screenshot(path=assets/(src.stem+'.png'))
        page.close()
    browser.close()
