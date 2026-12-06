// node render.mjs '[["in.svg","out.png"], …]'  … SVG を 1024×1024 の PNG にする（tests/ の playwright。Windows では CHROME に Chrome の場所）
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require = createRequire(new URL('../../tests/package.json', import.meta.url));
const { chromium } = require('playwright');

const jobs = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
for (const [svg, png] of jobs) {
  await page.goto(pathToFileURL(svg).href);
  await page.screenshot({ path: png });
}
await browser.close();
