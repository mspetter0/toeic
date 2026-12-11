import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); page=await (await b.new_context(viewport={'width':1440,'height':900})).new_page()
        errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
        await page.goto('http://127.0.0.1:8765/index.html', wait_until='networkidle')
        await page.evaluate('window.__toeic.openUniv()')
        await page.wait_for_timeout(600)
        print('univ children', await page.evaluate("document.querySelector('#univBody').children.length"))
        await page.screenshot(path='screenshots/v2_univ.png')
        print('errs', errs)
        await b.close()
asyncio.run(main())
