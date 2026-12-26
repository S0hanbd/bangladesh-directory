"""Clicks through the running site in a real browser, on a desktop and on phone sizes.

usage: python test_site.py [http://127.0.0.1:8080]      needs: pip install playwright, playwright install chromium
"""
import asyncio
import csv
import io
import sys

from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8080"
HOME = "Find the offices"
DESKTOP, PHONES = (1280, 800), ((390, 844), (360, 800), (320, 640))
SMALL = """() => [...document.querySelectorAll('a, button, input, select, label.check')].filter((e) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!r.width || s.visibility === 'hidden' || e.closest('[hidden], .skip, p, dd, .check input') || e.type === 'checkbox' || e.type === 'radio') return false;
    return r.height < 43.5 || r.width < 43.5;
  }).map((e) => `${e.className || e.tagName} "${e.textContent.slice(0, 24)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`)"""
TINY = """() => [...document.querySelectorAll('body *')].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
    && e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className + ' ' + e.textContent.slice(0, 30))"""
WIDE = "document.documentElement.scrollWidth - document.documentElement.clientWidth"


class Page:
    """A browser page that fails the test on any script error."""

    def __init__(self, browser, size, lang="en", new=False, **more):
        self.new = new
        self.browser, self.size, self.lang, self.more, self.errors = browser, size, lang, more, []

    async def __aenter__(self):
        phone = self.size[0] < 500
        self.context = await self.browser.new_context(viewport=dict(zip(("width", "height"), self.size)), is_mobile=phone, has_touch=phone, **self.more)
        await self.context.add_init_script(f"localStorage.lang || localStorage.setItem('lang', '{self.lang}')" + ('' if self.new else "; localStorage.setItem('welcomed', '1')"))
        self.page = await self.context.new_page()
        self.page.set_default_timeout(10000)
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: self.errors.append(m.text) if m.type in ("error", "warning") else None)
        return self.page

    async def __aexit__(self, kind, *_):
        await self.context.close()
        assert kind or not self.errors, self.errors


async def until(page, condition):
    """wait_for_function would need eval, which the site's own security policy forbids"""
    for _ in range(200):
        if await page.evaluate(condition):
            return
        await page.wait_for_timeout(50)
    raise AssertionError(f"never true: {condition} at {page.url}")


async def heading(page, text):
    await page.locator("#panel h1", has_text=text).wait_for()


async def tab(page, name):
    await page.locator(f"[data-tab={name}]").click()
    await until(page, f"!document.querySelector('#part-{name}').hidden && document.querySelectorAll('.part:not([hidden])').length === 1")


async def settled(page):
    await until(page, "!document.querySelector('#labels').classList.contains('away') && !document.querySelector('[aria-busy]')")


async def drill_down(browser):
    """country > district > upazila > union > village by clicking the map, then back with the browser button"""
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE)
        await heading(page, HOME)
        await page.wait_for_timeout(1700)
        steps = 2  # the first click also adds the division
        for at, name in (("d47", "Dhaka"), ("u366", None), ("area", None), ("village", None)):
            await settled(page)
            if at == "area":  # the largest named union
                at = await page.evaluate("[...document.querySelectorAll('.area:not(.blank)')].sort((a, b) => b.getBBox().width - a.getBBox().width)[0].dataset.id")
            if at == "village":
                at = await page.evaluate("document.querySelector('circle.village')?.dataset.id")
                if not at:
                    break
            shape = page.locator(f"#svg [data-id='{at}']")
            spot = await shape.evaluate("""(e) => { const m = e.getScreenCTM(), [x, y] = e.item ? e.item.c : [+e.getAttribute('cx'), +e.getAttribute('cy')];
                return [m.a * x + m.e, m.d * y + m.f]; }""")
            await page.mouse.click(*spot)
            await page.wait_for_url(f"**/?p={at}*")
            steps += 1
            await until(page, f"document.querySelectorAll('#trail > *').length === {steps}")
            if name:
                await heading(page, name)
        await settled(page)
        depth = len(await page.locator("#trail > *").all())
        assert depth >= 5, depth
        await page.go_back()
        await until(page, f"document.querySelectorAll('#trail > *').length === {depth - 1}")
        await page.locator("#trail a").first.click()
        await heading(page, HOME)


async def records(browser):
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE + "/?p=d1")
        await tab(page, "directory")
        await page.locator(".tiles [data-group=health]").click()
        first = page.locator(".list .record").first
        await first.locator(".line").click()
        await first.locator(".detail dt", has_text="Source").wait_for()
        assert await first.locator(".detail a[target=_blank]").count()
        assert (await page.locator(".list .record").count()) == 30
        await page.locator(".more").click()
        await until(page, "document.querySelectorAll('.list .record').length === 60")
        names = await page.locator(".list .record").evaluate_all("(r) => r.map((e) => e.dataset.id)")
        assert len(set(names)) == 60, "a record was listed twice"
        await page.locator(".filters input[type=search]").fill("zzzzqq")
        await page.locator(".list .empty").wait_for()
        await page.locator(".filters input[type=search]").fill("")
        await page.locator("circle.pin").first.wait_for()
        await settled(page)
        await page.locator("circle.pin").nth(5).dispatch_event("click")
        await page.locator(".picked .detail").wait_for()
        assert "r=" in page.url
        await page.reload()
        await page.locator(".picked .detail").wait_for()
        assert "g=health" in page.url and await page.locator(".tiles [aria-pressed=true]").get_attribute("data-group") == "health"


async def search(browser):
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE + "/search")
        box = page.locator("#q")
        for text, want in (("UNO Savar", "Savar"), ("সাভার", "Savar"), ("civil surgeon", "Civil Surgeon")):
            await box.fill(text)
            await page.locator(".results .record", has_text=want).first.wait_for()
        await box.fill("savr")
        await page.locator(".suggest button").click()
        await page.locator(".found-places a", has_text="Upazila").first.wait_for()
        await page.locator("#view-search .place-field input").fill("rangpur")
        await page.locator("#view-search .options li").first.wait_for()
        await page.keyboard.press("ArrowDown")
        await page.keyboard.press("Enter")
        await page.wait_for_url("**place=*")
        await box.fill("bank")
        await page.locator(".pills button", has_text="Banks").click()
        await page.wait_for_url("**grp=bank*")
        await page.locator(".count a").click()
        await page.wait_for_url("**/download?**")
        assert "grp=bank" in page.url and "q=bank" in page.url
        await page.go_back()
        await page.locator(".results .record").first.wait_for()
        await page.locator(".results .record .line").first.click()
        await page.locator(".detail a[data-link]").first.click()
        await page.locator("#panel h1").wait_for()


async def download(browser):
    async with Page(browser, DESKTOP, accept_downloads=True) as page:
        await page.goto(BASE + "/download?place=d1&grp=emergency")
        button = page.locator("button.get:enabled")
        await button.wait_for()
        count = int("".join(c for c in await button.locator("small").inner_text() if c.isdigit()))
        await button.click()
        await page.locator(".promise h2").wait_for()
        await page.keyboard.press("Escape")  # no promise, no file
        await until(page, "!document.querySelector('.promise')")
        await button.click()
        async with page.expect_download() as waiting:
            await page.locator(".promise a.solid").click()
        await until(page, "!document.querySelector('.promise')")
        with open(await (await waiting.value).path(), encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(io.StringIO(f.read())))
        assert len(rows) == count and {r["district"] for r in rows} == {"Cumilla"}, (len(rows), count)
        await page.locator("label", has_text="Lists of places").click()
        await page.locator("label", has_text="Villages").first.click()
        await page.locator(".preview td", has_text="village").first.wait_for()
        assert await page.locator(".tables li").count() >= 25
        assert not await page.locator("#view-download a[download]").count(), "a file can be reached without the promise"
        await page.locator(".bundles button").first.click()
        assert "promise=legal" in await page.locator(".promise a.solid").get_attribute("href")
        await page.locator(".promise .quiet").click()
        for path in ("/api/export?place=d1&grp=emergency", "/files/bangladesh-geo-data-csv.zip"):
            answer = await page.request.get(BASE + path, max_redirects=0)
            assert answer.status == 302 and answer.headers["location"] == "/download", path


async def languages(browser):
    async with Page(browser, DESKTOP, "bn") as page:
        for path in ("/", "/?p=u1", "/search", "/download", "/about"):
            await page.goto(BASE + path)
            await page.wait_for_timeout(600)
            await page.locator(".public:visible", has_text="উন্মুক্ত ছিল").first.wait_for()
            assert await page.evaluate("document.documentElement.lang") == "bn"
        await page.goto(BASE + "/?p=d1")
        await heading(page, "কুমিল্লা")
        await page.locator("#lang").click()
        await heading(page, "Cumilla")
        await page.reload()
        await heading(page, "Cumilla")


async def odd_addresses(browser):
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE + "/?p=m3")
        await page.locator("#panel h1").wait_for()
        await page.locator("#trail a").first.click()
        await heading(page, HOME)
        # quick clicks: the last one wins
        await page.evaluate("for (const p of ['d1', 'd2', 'u5', 'd47']) { const a = document.createElement('a'); a.href = `/?p=${p}`; a.dataset.link = ''; document.body.append(a); a.click(); a.remove(); }")
        await heading(page, "Dhaka")
        await settled(page)
        assert "p=d47" in page.url and await page.locator("#trail [aria-current]").inner_text() == "Dhaka"
    unknown = Page(browser, DESKTOP)
    async with unknown as page:
        await page.goto(BASE + "/?p=<img src=x onerror=alert(1)>&g=__proto__")
        await page.locator("#panel .empty").wait_for()
        unknown.errors.clear()  # the browser logs the 400 answer
    lost = Page(browser, DESKTOP)
    async with lost as page:
        answer = await page.goto(BASE + "/no/such/page")
        assert answer.status == 404 and "text/html" in answer.headers["content-type"]
        await page.locator("#view-missing a.solid").click()
        await heading(page, HOME)
        lost.errors.clear()  # the browser logs the 404 answer


async def first_visit(browser, size):
    """the question, the whole tour, and never again; a shared link is not covered"""
    async with Page(browser, size, "bn", new=True) as page:
        await page.goto(BASE)
        await page.locator(".welcome button", has_text="English").click()
        await page.locator(".welcome h2", has_text="Welcome").wait_for()
        await page.locator(".welcome .solid").click()
        for step in range(1, 7):
            await page.locator(".tour .step", has_text=f"Step {step} of 6").wait_for()
            await until(page, "!document.querySelector('.tour[aria-busy]')")
            await page.wait_for_timeout(500)
            fits = await page.evaluate("""() => { const c = document.querySelector('.card').getBoundingClientRect(), h = document.querySelector('.hole').getBoundingClientRect();
                return [c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, h.width > 40 && h.height > 30 && h.bottom <= innerHeight && h.top >= 0]; }""")
            assert all(fits), f"tour step {step} at {size}: {fits}"
            await page.locator(".tour .solid").click()
        await heading(page, HOME)
        assert not await page.locator("dialog").count()
        await page.reload()
        await heading(page, HOME)
        await page.wait_for_timeout(500)
        assert not await page.locator("dialog").count(), "asked twice"
        await page.goto(BASE + "/?p=u5")
        await page.locator(".ends [data-tour]").click()
        await page.locator(".tour .step").wait_for()
        await page.keyboard.press("Escape")
        await page.wait_for_url("**/?p=u5*")
    async with Page(browser, size, new=True) as page:
        await page.goto(BASE + "/?p=u138")
        await page.locator(".welcome.aside .clear").click()
        await page.locator(".needs .call").first.wait_for()


async def needed(browser):
    """the numbers at the top: right kinds, right place, every record with its source"""
    async with Page(browser, DESKTOP, permissions=["clipboard-read", "clipboard-write"]) as page:
        for place, kinds in (("u138", {"police", "hospital", "fire", "head", "land"}), ("d1", {"police", "hospital", "fire", "head"}), ("n1", {"police", "hospital"})):
            answer = await (await page.request.get(f"{BASE}/api/place?id={place}")).json()
            assert kinds <= {n["need"] for n in answer["needs"]}, (place, kinds)
            for need in answer["needs"]:
                if "record" in need:
                    assert need["record"]["source"].startswith("http") and need["in"]["id"] in [p["id"] for p in need["record"]["at"]], need
        assert [n["record"]["phone"] for n in (await (await page.request.get(f"{BASE}/api/place?id=bd")).json())["needs"]][:2] == ["999", "333"]
        await page.goto(BASE + "/?p=d1")
        await tab(page, "numbers")
        await page.locator(".needs a.line", has_text="police stations").click()
        await page.wait_for_url("**t=thana*")
        await until(page, "document.querySelectorAll('.list .record').length > 5 && !document.querySelector('[aria-busy]')")
        assert set(await page.locator(".list .who span:not(.at)").all_inner_texts()) == {"Police station (thana)"}
        await page.goto(BASE + "/?p=u138")
        await page.locator(".needs .line").first.click()
        await page.locator(".needs .acts button", has_text="Copy").click()
        assert await page.evaluate("navigator.clipboard.readText()") == (await page.locator(".needs .call").first.get_attribute("href"))[4:]
        await page.locator(".needs .acts button", has_text="Share").first.click()
        await page.goto(await page.evaluate("navigator.clipboard.readText()"))
        await page.locator(".picked .detail").wait_for()
        await page.goto(BASE)
        await page.locator(".last", has_text="Puthia").click()
        await heading(page, "Puthia")
        await page.locator("#top-search input").fill("sreemangal")
        await page.locator("#top-search .options li").first.click()
        await heading(page, "Sreemangal")
        await page.locator("#top-search input").fill("civil surgeon")
        await page.keyboard.press("Enter")
        await page.locator(".results .record").first.wait_for()


async def numbers(browser):
    """every number behind the map is the length of its list; the map itself carries names only"""
    async with Page(browser, DESKTOP) as page:
        async def ask(url):
            return await (await page.request.get(BASE + url)).json()
        for place, choice in (("bd", ""), ("bd", "&grp=emergency"), ("v6", "&grp=bank&phone=1"), ("d1", "&grp=health"), ("d1", "&grp=officers&q=engineer"), ("u1", "&grp=education")):
            parts = await ask(f"/api/spread?place={place}{choice}")
            assert parts, (place, choice)
            for part, (n, top) in list(parts.items())[:12]:
                assert n == (await ask(f"/api/records?limit=1&place={part}{choice}"))["total"] and sum(k[1] for k in top) <= n, (place, choice, part)
        await page.goto(BASE)
        await tab(page, "directory")
        await page.locator("#panel [data-group=emergency]").click()
        await page.wait_for_url("**g=emergency*")
        await settled(page)
        want = (await ask("/api/spread?place=bd&grp=emergency"))["d47"][0]
        await until(page, "document.querySelector('#svg [data-id=d47]').dataset.q")
        labels = await page.locator("#labels span").all_inner_texts()
        assert "Dhaka" in labels and len(set(labels)) >= 55 and not any(c.isdigit() for c in "".join(labels)), labels
        spot = await page.evaluate("(() => { const e = document.querySelector('#svg [data-id=d47]'), m = e.getScreenCTM(); return [m.a * e.item.c[0] + m.e, m.d * e.item.c[1] + m.f]; })()")
        await page.mouse.move(*spot, steps=3)
        assert await page.locator("#tip b").inner_text() == str(want)
        await page.locator("#closer").click()
        await page.locator("#recentre").click()
        await settled(page)
        await page.locator(".opened .up").click()  # back to all subjects
        await until(page, "document.querySelector('.opened').hidden && !location.search.includes('g=')")
        await page.set_viewport_size({"width": 1000, "height": 800})
        await page.locator("#panel .tiles [data-group=health]").wait_for()


async def panel_tabs(browser):
    """one part at a time, the subject travels along to the next place, and back returns to the same tab"""
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE + "/?p=u138")
        assert await page.locator("[role=tab][aria-selected=true]").get_attribute("data-tab") == "numbers"
        await tab(page, "places")
        await page.locator(".chips a").first.click()
        await until(page, "document.querySelectorAll('#trail > *').length === 5")
        await page.go_back()
        await until(page, "document.querySelectorAll('#trail > *').length === 4 && document.querySelector('[data-tab=places]').ariaSelected === 'true'")
        await tab(page, "directory")
        await page.locator(".tiles [data-group=health]").click()
        await page.wait_for_url("**g=health*")
        await page.locator(".head .up").click()
        await page.wait_for_url("**/?p=d15&g=health")
        await page.locator(".opened h3", has_text="Health").wait_for()
        await page.go_back()
        await page.wait_for_url("**/?p=u138&g=health")
        await page.locator(".brand").click()
        await heading(page, HOME)
        assert await page.locator("[role=tab][aria-selected=true]").get_attribute("data-tab") == "places"
        await page.locator("[data-tab=places]").press("ArrowRight")
        await until(page, "document.activeElement.dataset.tab === 'numbers' && !document.querySelector('#part-numbers').hidden")
        await page.goto(BASE + "/?p=u1")
        await tab(page, "places")
        await page.locator(".narrow input").fill("zzzz")
        await page.locator(".chips .empty").wait_for()
        assert await page.evaluate(WIDE) <= 0 and await page.evaluate("getComputedStyle(document.body).overflowY") == "hidden"


async def my_location(browser):
    for spot, wants in (((23.8583, 90.2667, 50), "Savar"), ((22.57, 88.36, 50), None), ((23.8583, 90.2667, 20000), "Dhaka")):
        async with Page(browser, PHONES[0], geolocation=dict(zip(("latitude", "longitude", "accuracy"), spot)), permissions=["geolocation"]) as page:
            await page.goto(BASE)
            await settled(page)
            await page.locator("#locate").tap()
            if wants:
                await heading(page, wants)
            else:
                await page.locator("#map-say", has_text="not inside Bangladesh").wait_for()


async def phone(browser, size, lang):
    async with Page(browser, size, lang) as page:
        for path in ("/", "/?p=d1&g=health", "/?p=u1", "/?p=n1", "/?p=m30", "/search?q=savar", "/download", "/download?set=places&level=village", "/about"):
            await page.goto(BASE + path)
            await until(page, "!document.querySelector('[aria-busy]') && document.querySelector('h1')")
            await page.wait_for_timeout(500)
            where = f"{path} at {size[0]}px, {lang}"
            assert await page.evaluate(WIDE) <= 0, f"sideways scrolling: {where}"
            assert not (found := await page.evaluate(SMALL)), f"small targets: {where}: {found[:6]}"
            assert not (found := await page.evaluate(TINY)), f"text under 12px: {where}: {found[:6]}"
        await page.goto(BASE)  # the country: a tap opens the division, not one of 64 tiny districts
        await settled(page)
        await page.wait_for_timeout(1700)
        spot = await page.evaluate("(() => { const e = document.querySelector('#svg [data-id=d47]'), m = e.getScreenCTM(); return [m.a * e.item.c[0] + m.e, m.d * e.item.c[1] + m.f]; })()")
        await page.touchscreen.tap(*spot)
        await page.wait_for_url("**/?p=v6")
        await page.goto(BASE + "/?p=u1")
        await tab(page, "directory")
        await page.locator(".tiles [data-group=education]").tap()
        await until(page, "(() => { const t = document.querySelector('.opened').getBoundingClientRect().top; const b = document.querySelector('.tabs').getBoundingClientRect(); return b.top < 60 && t > 40 && t < b.bottom + 20; })()")
        await page.goto(BASE + "/?p=d1")
        await page.locator(".chips a").first.tap()
        await page.wait_for_url("**/?p=u*")
        await until(page, "scrollY < 5")
        await page.locator(".nav a").nth(1).tap()
        await page.locator("#q").wait_for()


async def calm(browser):
    async with Page(browser, DESKTOP, reduced_motion="reduce") as page:
        await page.goto(BASE + "/?p=d1")
        await heading(page, "Cumilla")
        await page.wait_for_timeout(300)
        assert not await page.evaluate("document.getAnimations().length")


async def private(browser):
    """no census figures for a village of five households or fewer, no count of men, and a contact link on every page"""
    async with Page(browser, DESKTOP) as page:
        await page.goto(BASE + "/?p=m64")
        await page.locator("#panel h1").wait_for()
        await settled(page)
        text = await page.locator("#panel").inner_text()
        assert "households" not in text.lower() and "Women and girls" not in text, text
        await page.goto(BASE + "/?p=m1")
        await page.locator("#panel", has_text="Women and girls").wait_for()
        assert "Male" not in await page.locator("#panel").inner_text()
        address = await page.evaluate("import('/js/contact.js').then((m) => m.CONTACT)")
        link = f"a[href='mailto:{address}']" if address else "a[href*='/issues']"  # without an address, the GitHub issues page
        assert await page.locator(f"footer.ends .contact-line {link}").count() == 1
        await page.goto(BASE + "/about")
        await page.locator("#view-about h2").first.wait_for()
        assert await page.locator(f"#contact {link}").count() == 1


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        jobs = [f(browser) for f in (drill_down, records, search, download, languages, odd_addresses, calm, needed, my_location, numbers, panel_tabs, private)]
        names = ["drill down", "records", "search", "download", "languages", "odd addresses", "reduced motion", "needed most", "my location", "numbers on the map", "panel tabs", "private details"]
        for size in (DESKTOP, PHONES[0], PHONES[2]):
            jobs.append(first_visit(browser, size))
            names.append(f"first visit {size[0]}")
        for size in PHONES:
            jobs.append(phone(browser, size, "bn" if size[0] == 360 else "en"))
            names.append(f"phone {size[0]}")
        slots, failed = asyncio.Semaphore(4), 0

        async def run(job):
            async with slots:
                return await job
        for name, result in zip(names, await asyncio.gather(*map(run, jobs), return_exceptions=True)):
            failed += bool(result)
            print("FAIL" if result else "ok  ", name, str(result or "")[:900])
        await browser.close()
    sys.exit(bool(failed))


asyncio.run(main())
