import asyncio
from playwright.async_api import async_playwright

URL='https://mspetter0.github.io/toeic/'

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
        ctx=await b.new_context(viewport={'width':1440,'height':900}, permissions=['microphone'])
        page=await ctx.new_page()
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(600)
        await page.screenshot(path='screenshots/live_home.png')
        await page.evaluate('window.__toeic.setTimerScale(0.08)')
        await page.evaluate("window.__toeic.openSet('setD')")
        await page.wait_for_timeout(300)
        await page.screenshot(path='screenshots/live_intro.png')
        await page.click('#ovStart'); await page.wait_for_timeout(2600)
        await page.screenshot(path='screenshots/live_mictest.png')
        print('mic', await page.evaluate('window.__toeic.micTest.state()'))
        await page.click('#mtSkip'); await page.wait_for_timeout(600)
        await page.screenshot(path='screenshots/live_directions.png')
        # Q3: 긴 등장 지연으로 '글씨 먼저' 화면 캡처
        await page.evaluate('window.__toeic.setRevealDelay(4000)')
        for _ in range(40):
            qn=await page.evaluate("(document.querySelector('#exQ')||{}).textContent||''")
            if qn.startswith('Question 3'):
                break
            try:
                btn=page.locator('#btnSkip')
                if await btn.is_visible() and await btn.is_enabled(): await btn.click()
            except Exception: pass
            await page.wait_for_timeout(150)
        for _ in range(40):
            if await page.evaluate('window.__toeic.phase()')=='prep': break
            await page.wait_for_timeout(80)
        await page.screenshot(path='screenshots/live_q3_text.png')
        await page.wait_for_timeout(4300)
        await page.screenshot(path='screenshots/live_q3_photo.png')
        # Q8 표
        for _ in range(80):
            qn=await page.evaluate("(document.querySelector('#exQ')||{}).textContent||''")
            if qn.startswith('Question 8'):
                break
            try:
                btn=page.locator('#btnSkip')
                if await btn.is_visible() and await btn.is_enabled(): await btn.click()
            except Exception: pass
            await page.wait_for_timeout(120)
        await page.wait_for_timeout(500)
        await page.screenshot(path='screenshots/live_q8_table.png')
        # 끝까지
        for _ in range(300):
            if await page.is_visible('#screen-results'): break
            try:
                btn=page.locator('#btnSkip')
                if await btn.is_visible() and await btn.is_enabled(): await btn.click()
            except Exception: pass
            await page.wait_for_timeout(110)
        await page.wait_for_timeout(1200)
        print('results', await page.is_visible('#screen-results'))
        await page.screenshot(path='screenshots/live_results.png')
        # 모바일
        m=await b.new_context(viewport={'width':390,'height':844}, permissions=['microphone'], is_mobile=True, has_touch=True, device_scale_factor=2)
        mp=await m.new_page()
        await mp.goto(URL, wait_until='networkidle')
        await mp.evaluate("window.__toeic.openSet('setG')")
        await mp.click('#ovStart'); await mp.wait_for_timeout(2400)
        await mp.screenshot(path='screenshots/live_mobile_mictest.png')
        await mp.click('#mtSkip'); await mp.wait_for_timeout(600)
        await mp.screenshot(path='screenshots/live_mobile_directions.png')
        print('mobile ok')
        await b.close()

asyncio.run(main())
