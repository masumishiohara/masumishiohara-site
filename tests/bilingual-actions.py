"""Exercise work anchors, aliases, local frame settings and lightboxes."""
import sys
import shutil
from playwright.sync_api import sync_playwright

url = sys.argv[1].rstrip("/")
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(locale="ja-JP")
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(7000)
    for prefix in ("", "/ja"):
        page.goto(url+prefix+"/works")
        page.wait_for_url(url+prefix+"/projects/botanical-portraits")
    route = "/works/canvas-botanical-studies"
    page.goto(url+route)
    anchor = page.locator(".workCard").last.get_attribute("id")
    page.goto(url+route+"?view=series#"+anchor)
    for prefix in ("/ja", ""):
        page.locator(".languageSwitch").click()
        page.wait_for_url(url+prefix+route+"?view=series#"+anchor)
        assert page.locator("#"+anchor).count() == 1
    for slug in ("growth-process","sculptural-fruit","vellum-prints","breeding-archive"):
        names = []
        for prefix in ("", "/ja"):
            page.goto(url+prefix+"/projects/"+slug)
            page.locator(".designButton").last.click()
            names.append(page.locator(".maisonLatin").all_text_contents())
            assert len(names[-1]) == 22
            panel = page.locator(".frameControlPanel")
            panel.locator(".controlGroup").last.locator("button").first.click()
            panel.locator(".controlGroup").last.locator("button").last.click()
            panel.locator(".saveDesignButton").click()
            panel.locator(".controlActions button").first.click()
            page.locator(".maisonCard").last.click()
            page.locator(".modalClose").click()
            assert page.locator(".lightbox").count() == 0
        # The final label is a generic description, not a scientific name.
        assert names[0][-1] == "Botanical Specimen" and names[1][-1] == "植物標本"
        assert names[0][:-1] == names[1][:-1]
    browser.close()
assert not errors, errors
print("Aliases, anchor roundtrip, four paired frame panels, Latin names and lightboxes passed.")
