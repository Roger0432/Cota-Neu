import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Request, Response } from 'express'

interface TrailMap {
  url: string
  extension: 'pdf' | 'jpg'
}

const trailMaps: Record<string, TrailMap> = {
  'baqueira-beret': {
    url: 'https://baqueira-static.s3.eu-south-2.amazonaws.com/pro/Mapa%20Baqueira%20Beret%2026_27_page-0001.jpg?VersionId=481imBdy2rw7DEXidXcOVf_TspoJUoun',
    extension: 'jpg',
  },
  'la-molina': {
    url: 'https://pirineu365.cat/wp-content/uploads/2026/11/planol_hivern_molina_digital_2027.pdf',
    extension: 'pdf',
  },
  'masella': {
    url: 'https://www.masella.com/uploads/tinymce/MAPA_DAVANT_2324.pdf',
    extension: 'pdf',
  },
  'boi-taull': {
    url: 'https://pirineu365.cat/wp-content/uploads/2026/10/planol-hivern-boi-taull-2025_print_AAFF.jpg',
    extension: 'jpg',
  },
  'espot': {
    url: 'https://pirineu365.cat/wp-content/uploads/2025/10/Planol-Pistes-Espot-Esqui-24-25-3.pdf',
    extension: 'pdf',
  },
  'port-aine': {
    url: 'https://pirineu365.cat/wp-content/uploads/2025/10/planol_hivern_portaine2025_digital-2.pdf',
    extension: 'pdf',
  },
  'vallter': {
    url: 'https://pirineu365.cat/wp-content/uploads/2026/11/Mapa-Vallter-2026-27-1.pdf',
    extension: 'pdf',
  },
  'vall-de-nuria': {
    url: 'https://pirineu365.cat/wp-content/uploads/2025/10/planol_hivern_nuria_2025_digital1-1.pdf',
    extension: 'pdf',
  },
  'port-del-comte': {
    url: 'https://portdelcomte.net/wp-content/uploads/2026/11/PLANO-PDC-2026.pdf',
    extension: 'pdf',
  },
  'tavascan': {
    url: 'https://www.tavascan365.com/wp-content/uploads/2025/08/mapa-pistes-tavascan.pdf',
    extension: 'pdf',
  },
}

const contentTypes = { pdf: 'application/pdf', jpg: 'image/jpeg' }
const maxFileSize = 20 * 1024 * 1024

export function getTrailMap(slug: string): TrailMap | undefined {
  return Object.hasOwn(trailMaps, slug) ? trailMaps[slug] : undefined
}

export async function downloadTrailMap(request: Request<{ slug: string }>, response: Response) {
  const { slug } = request.params
  const trailMap = getTrailMap(slug)
  if (!trailMap) {
    response.status(404).json({ error: 'Plànol no disponible per a aquesta estació' })
    return
  }

  try {
    const upstream = await fetch(trailMap.url, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    })
    const contentType = upstream.headers.get('content-type')?.split(';')[0]
    const length = Number(upstream.headers.get('content-length'))
    // A redirect lets the visitor open the original when the file cannot be streamed.
    if (!upstream.ok || contentType !== contentTypes[trailMap.extension] || length <= 0 || length > maxFileSize) {
      await upstream.body?.cancel()
      response.redirect(trailMap.url)
      return
    }

    response.attachment(`planol-pistes-${slug}.${trailMap.extension}`)
    response.set('X-Content-Type-Options', 'nosniff')
    if (!upstream.body) {
      response.end()
      return
    }
    // Node fetch returns a Web stream. The DOM and Node declarations differ.
    const stream = upstream.body as Parameters<typeof Readable.fromWeb>[0]
    await pipeline(Readable.fromWeb(stream), response)
  } catch (error) {
    if (!response.headersSent && !response.destroyed) response.redirect(trailMap.url)
    else if (!response.destroyed) response.destroy(error instanceof Error ? error : undefined)
  }
}
