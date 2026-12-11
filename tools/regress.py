import asyncio, json
from playwright.async_api import async_playwright

async def main():
    logs=[]
    async with async_playwright() as p:
        b = await p.chromium.launch()
        page = await (await b.new_context(viewport={'width':1440,'height':900})).new_page()
        page.on('pageerror', lambda e: logs.append('pageerror: '+str(e)))
        page.on('console', lambda m: logs.append(m.type+': '+m.text) if m.type=='error' else None)
        await page.goto('http://127.0.0.1:8765/index.html', wait_until='networkidle')
        checks = {}
        checks['setCards'] = await page.eval_on_selector_all('.set-card', 'e=>e.length')
        checks['trendCards'] = await page.eval_on_selector_all('.trend-card', 'e=>e.length')
        await page.evaluate('window.__toeic.openBank(2)')
        await page.wait_for_timeout(400)
        checks['bankItems'] = await page.eval_on_selector_all('#bankFolders .bank-item, #bankFolders .q-item, #bankFolders article', 'e=>e.length')
        await page.evaluate('window.__toeic.openPatterns()')
        await page.wait_for_timeout(300)
        checks['patterns'] = await page.eval_on_selector_all('#patternBody *', 'e=>e.length')
        await page.evaluate('window.__toeic.openUniv()')
        await page.wait_for_timeout(400)
        checks['univItems'] = await page.eval_on_selector_all('#univBody .univ-item, #univBody article, #univBody li', 'e=>e.length')
        await page.evaluate('window.__toeic.openScores()')
        await page.wait_for_timeout(300)
        checks['scoresWrap'] = await page.is_visible('#scoresWrap')
        # bank part 1 includes new sets?
        await page.evaluate('window.__toeic.openBank(2)')
        await page.wait_for_timeout(200)
        folders = await page.evaluate("window.__toeic.bankModel(2).map(f=>f.title)")
        checks['part2Folders'] = folders
        print(json.dumps(checks, ensure_ascii=False))
        print('ERRORS', logs[:8])
        await b.close()

asyncio.run(main())
