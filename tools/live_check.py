import asyncio, json
from playwright.async_api import async_playwright

URL='https://mspetter0.github.io/toeic/'

async def main():
    logs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required'])
        page=await (await b.new_context(viewport={'width':1440,'height':900}, permissions=['microphone'])).new_page()
        page.on('pageerror', lambda e: logs.append('pageerror: '+str(e)))
        page.on('console', lambda m: logs.append(m.type+': '+m.text) if m.type=='error' else None)
        await page.goto(URL, wait_until='networkidle')
        await page.wait_for_timeout(800)
        print('sets', await page.evaluate('window.__toeic.sets().length'))
        await page.evaluate('window.__toeic.setTimerScale(0.06)')
        await page.evaluate("window.__toeic.openSet('setH')")
        await page.wait_for_timeout(400)
        await page.screenshot(path='screenshots/live_01_intro.png')
        await page.click('#ovStart')
        await page.wait_for_timeout(2600)
        await page.screenshot(path='screenshots/live_02_mictest.png')
        print('mic', await page.evaluate('window.__toeic.micTest.state()'))
        await page.click('#mtSkip')
        await page.wait_for_timeout(600)
        await page.screenshot(path='screenshots/live_03_directions.png')
        g=0
        while g<500:
            g+=1
            if await page.is_visible('#screen-results'): break
            try:
                btn=page.locator('#btnSkip')
                if await btn.is_visible() and await btn.is_enabled(): await btn.click()
            except Exception: pass
            await page.wait_for_timeout(110)
        await page.wait_for_timeout(1000)
        print('results', await page.is_visible('#screen-results'))
        r = await page.evaluate('window.__toeic.grade.result()')
        print('grade', (r or {}).get('total'), (r or {}).get('grade'), (r or {}).get('method'))
        await page.screenshot(path='screenshots/live_04_results.png')
        print('ERRORS', logs[:6])
        await b.close()

asyncio.run(main())
