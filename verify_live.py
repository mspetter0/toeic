import os, time
from playwright.sync_api import sync_playwright

ROOT = "/workspace"
URL = "https://mspetter0.github.io/toeic/"
OUT = os.path.join(ROOT, "projects/toeic-speaking-web/screenshots")
os.makedirs(OUT, exist_ok=True)
errors, failed = [], []

def attach(pg, tag):
    pg.on("console", lambda m: errors.append(f"[{tag}] {m.type}: {m.text[:160]}") if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(f"[{tag}] pageerror: {str(e)[:200]}"))
    pg.on("requestfailed", lambda r: failed.append(f"{r.url} :: {r.failure}"))

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"])

    for name, w, h, mobile, dsf in [("mobile", 390, 844, True, 2), ("desktop", 1280, 800, False, 1)]:
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dsf, is_mobile=mobile,
                            has_touch=mobile, locale="ko-KR", timezone_id="Asia/Seoul", permissions=["microphone"])
        pg = ctx.new_page(); attach(pg, name)
        pg.goto(URL, wait_until="networkidle")
        pg.wait_for_timeout(900)
        pg.screenshot(path=f"{OUT}/live_home_{name}.png")
        # fonts/images loaded?
        imgs = pg.eval_on_selector_all("img", "els => els.map(e => [e.src.split('/').pop(), e.naturalWidth])")
        print(name, "home title:", pg.title())
        ctx.close()

    # exam flow on live mobile
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True,
                        has_touch=True, locale="ko-KR", permissions=["microphone"])
    pg = ctx.new_page(); attach(pg, "exam")
    pg.goto(URL, wait_until="networkidle")
    pg.evaluate("window.__toeic.setTimerScale(0.05)")
    pg.click('[data-set="0"]')
    pg.wait_for_timeout(400)
    pg.click("#ovStart")
    pg.wait_for_timeout(1000)
    print("Q1 screen:", pg.inner_text("#qNow"), pg.inner_text("#phaseLabel"))
    pg.screenshot(path=f"{OUT}/live_exam_mobile.png")
    # photo question: jump to Q3 quickly
    for _ in range(60):
        q = pg.inner_text("#qNow")
        if q == "3":
            break
        ov = pg.query_selector("#overlay:not([hidden])")
        if ov:
            bt = pg.query_selector("#btnNext")
            if bt: bt.click(); pg.wait_for_timeout(150); continue
        sk = pg.query_selector("#btnSkip")
        if sk and sk.is_visible() and not sk.is_disabled(): sk.click()
        pg.wait_for_timeout(200)
    pg.wait_for_timeout(600)
    pg.screenshot(path=f"{OUT}/live_exam_photo_mobile.png")
    photo_ok = pg.eval_on_selector(".photo-card img", "e => [e.naturalWidth, e.complete]") if pg.query_selector(".photo-card img") else None
    print("photo question image:", photo_ok)
    # run to results
    for _ in range(120):
        if pg.query_selector("#screen-results.is-active"): break
        ov = pg.query_selector("#overlay:not([hidden])")
        if ov:
            bt = pg.query_selector("#btnNext")
            if bt: bt.click(); pg.wait_for_timeout(120); continue
        sk = pg.query_selector("#btnSkip")
        if sk and sk.is_visible() and not sk.is_disabled(): sk.click()
        pg.wait_for_timeout(180)
    print("results reached:", bool(pg.query_selector("#screen-results.is-active")))
    if pg.query_selector("#screen-results.is-active"):
        print("cards:", pg.eval_on_selector_all(".r-card", "e => e.length"),
              "recordings:", pg.eval_on_selector_all(".r-rec audio", "e => e.length"))
        pg.screenshot(path=f"{OUT}/live_results_mobile.png")
    ctx.close(); b.close()

print("\nFAILED REQUESTS:", failed or "none")
print("CONSOLE ERRORS:", errors or "none")
