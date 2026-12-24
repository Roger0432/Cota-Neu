import { timingSafeEqual } from 'node:crypto'
import express from 'express'
import { resorts } from './catalog.js'
import { listResorts, zones } from './resorts.js'
import { downloadTrailMap } from './trail-maps.js'

const app = express()
app.disable('x-powered-by')

const frontendOrigin = process.env.FRONTEND_ORIGIN
if (frontendOrigin) {
  app.use('/api', (request, response, next) => {
    response.vary('Origin')
    if (request.get('origin') === frontendOrigin && request.method === 'GET') {
      response.set('Access-Control-Allow-Origin', frontendOrigin)
    }
    next()
  })
}

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' })
})

const stations = resorts.map(({ slug, name, region, zone, latitude, longitude }) => ({ slug, name, region, zone, latitude, longitude }))
app.get('/api/stations', (_request, response) => {
  response.set('Cache-Control', 'public, max-age=3600')
  response.json({ stations })
})

app.get('/api/resorts', async (request, response) => {
  const zone = request.query.zone ?? 'catalunya'
  if (typeof zone !== 'string' || !zones.includes(zone)) {
    response.status(404).json({ error: 'Zona no trobada' })
    return
  }
  if (request.query.stream === '1') {
    const group = stations.filter(item => item.zone === zone)
    response.set('Content-Type', 'application/x-ndjson; charset=utf-8')
    response.set('Cache-Control', 'no-store')
    response.set('X-Accel-Buffering', 'no')
    response.write(JSON.stringify({ stations: group }) + '\n')
    await Promise.all(group.map(async station => {
      try {
        const [resort] = await listResorts(station.slug)
        if (!response.destroyed) response.write(JSON.stringify({ resort }) + '\n')
      } catch {
        if (!response.destroyed) response.write(JSON.stringify({ failed: station.slug }) + '\n')
      }
    }))
    response.end()
    return
  }
  const data = await listResorts(undefined, zone)
  if (data.some(item => item.report)) response.set('Vercel-CDN-Cache-Control', 's-maxage=300, stale-while-revalidate=300')
  response.json({ resorts: data })
})

app.get('/api/resorts/:slug', async (request, response) => {
  if (!resorts.some(resort => resort.slug === request.params.slug)) {
    response.status(404).json({ error: 'Estació no trobada' })
    return
  }
  const [resort] = await listResorts(request.params.slug)
  if (resort.report) response.set('Vercel-CDN-Cache-Control', 's-maxage=300, stale-while-revalidate=300')
  response.json({ resort })
})

app.get('/api/resorts/:slug/trail-map', downloadTrailMap)

app.post('/api/refresh', async (request, response) => {
  const secret = process.env.CRON_SECRET
  const actual = Buffer.from(request.get('authorization') ?? '')
  const expected = Buffer.from(`Bearer ${secret ?? ''}`)
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    response.status(401).json({ error: 'No autoritzat' })
    return
  }
  const queue = [...zones]
  const snapshots: Awaited<ReturnType<typeof listResorts>> = []
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) snapshots.push(...await listResorts(undefined, queue.shift()))
  }))
  const forecasts = snapshots.filter(resort => resort.weather && !resort.weatherStale).length
  const reports = snapshots.filter(resort => resort.report).length
  response.status(forecasts || reports ? 200 : 503).json({ activeForecasts: forecasts, activeReports: reports })
})

app.use((_request, response) => {
  response.status(404).json({ error: 'Ruta no trobada' })
})

export default app
