import { chromium, devices, type Browser, type Page } from 'playwright-core'
import type { Resort } from './catalog.js'
import { type SkiReport, freshness, parseBaqueira, parseLleida, parseReport } from './reports.js'

async function launch() {
  const executablePath = process.env.CHROME_PATH
  if (executablePath) return chromium.launch({ executablePath })
  if (process.platform !== 'linux') return chromium.launch({ channel: 'chrome' })
  const { default: binary } = await import('@sparticuz/chromium')
  return chromium.launch({ executablePath: await binary.executablePath(), args: ['--disable-webgl', '--no-zygote'] })
}

// Share one short-lived browser across concurrent updates, with isolated pages.
let browser: Promise<Browser> | undefined
let readers = 0

export async function renderReport(url: string, extract?: (page: Page) => Promise<SkiReport>) {
  readers++
  browser ??= launch()
  try {
    const instance = await browser
    const { hostname } = new URL(url)
    const pirineu = hostname === 'pirineu365.cat'
    const baqueira = hostname === 'www.baqueira.es'
    const page = await instance.newPage({
      ...(baqueira ? devices['Desktop Chrome'] : {}),
      locale: baqueira ? 'es-ES' : 'ca-ES', timezoneId: 'Europe/Madrid', serviceWorkers: 'block',
    })
    try {
      await page.route('**/*', route => {
        const request = route.request()
        const target = new URL(request.url())
        if (pirineu && target.pathname.startsWith('/wp-content/plugins/')) return route.abort()
        const allowed = target.protocol === 'https:' &&
          (!pirineu || target.hostname === 'pirineu365.cat' || target.hostname.endsWith('.pirineu365.cat'))
        const type = request.resourceType()
        return allowed && (['document', 'script', 'xhr', 'fetch'].includes(type) || ((extract || baqueira) && type === 'stylesheet'))
          ? route.continue() : route.abort()
      })
      const response = await page.goto(url, { waitUntil: 'commit', timeout: 8000 })
      if (!response?.ok()) throw new Error('HTTP ' + response?.status())
      // Read the rendered report, never the network responses of the site's scripts.
      if (extract) return await extract(page)
      if (!pirineu) {
        const main = page.locator('#main')
        await main.locator('[data-hero-meteo-updated]').filter({ hasText: /\d+\/\d+\/\d+/ }).first()
          .waitFor({ timeout: 9000 })
        return parseBaqueira(await main.innerText(), url)
      }
      await page.locator('.highlight-container-item .highlight-info').filter({ hasText: /\d+\s*\/\s*\d+/ })
        .first().waitFor({ state: 'attached', timeout: 12000 })
      const html = await page.locator([
        '.status-date-updated', '.status-is-open-true', '.status-is-open-false',
        '.status-snow-min-max', '.status-snow-quality', '.highlight-container-item', '.meteo-observation-item',
      ].join(',')).evaluateAll(nodes => nodes.map(node => node.outerHTML).join(''))
      return parseReport(html, url)
    } finally {
      await page.close()
    }
  } finally {
    if (--readers === 0) {
      const current = browser
      browser = undefined
      await current.then(instance => instance.close()).catch(() => undefined)
    }
  }
}

export async function fetchReport(resort: Resort) {
  // Masella switches its printable Infoneu to tomorrow in the afternoon.
  // The dated summary on the official homepage still describes today.
  const url = resort.slug === 'masella' ? new URL('/', resort.website).href : resort.website
  const report = new URL(url).hostname === 'pirineu365.cat' || resort.slug === 'baqueira-beret'
    ? await renderReport(url)
    : await readHtml(url)
  if (freshness(report.asOf, Date.now()) === 'future') throw new Error('Future report')
  return report
}

async function readHtml(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return parseReport(await response.text(), url)
}

export async function fetchLleida(slug: string) {
  const url = 'https://esqui.aralleida.cat/estacions/' + slug + '-esqui-alpi/'
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return parseLleida(await response.text(), url, Date.now())
}
