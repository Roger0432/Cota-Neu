import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Request, Response } from 'express'

interface TrailMap {
  url: string
  extension: 'pdf' | 'jpg' | 'png' | 'webp'
  provider?: string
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
  'grandvalira': {
    url: 'https://www.grandvalira.com/sites/default/files/document/2026-02/MAPA_GV_CAT.pdf',
    extension: 'pdf',
  },
  'ordino-arcalis': {
    url: 'https://www.ordinoarcalis.com/sites/default/files/2025-10/OA_HI-25-26_PLANIGRAFIA_SL_CAT-CAS_PDF_SENSE%20LLEGENDA_compressed_page-0001.jpg',
    extension: 'jpg',
  },
  'pal-arinsal': {
    url: 'https://www.palarinsal.com/sites/default/files/document/2025-11/PA_HI%2025-26_MAPA_PLANIGRAFIA_AMB%20LLEGENDA.pdf',
    extension: 'pdf',
  },
  'astun': {
    url: 'https://astun.com/wp-content/uploads/2026/11/plano_pistas_ASTUN-2026.pdf',
    extension: 'pdf',
  },
  'candanchu': {
    url: 'https://astun.com/wp-content/uploads/2026/10/PLANO-CONJUNTO-2026-2027-VF.pdf',
    extension: 'pdf',
  },
  'cerler': {
    url: 'https://aramon.com/estaticos/userfiles/image/cerler-mapa-pistas-big.jpg',
    extension: 'jpg',
  },
  'formigal': {
    url: 'https://aramon.com/estaticos/userfiles/image/formigal-panticosa-mapa-pistas-big.jpg',
    extension: 'jpg',
  },
  'panticosa': {
    url: 'https://aramon.com/estaticos/userfiles/image/formigal-panticosa-mapa-pistas-big.jpg',
    extension: 'jpg',
  },
  'larra-belagua': {
    url: 'https://www.esquilarrabelagua.com/wp-content/uploads/2023/10/el-ferial.pdf',
    extension: 'pdf',
  },
  'abodi': {
    url: 'https://www.valledesalazar.com/wp-content/uploads/2020/02/mapa-pistas-irati-salazarzaraitzu.jpg',
    extension: 'jpg',
  },
  'ax-3-domaines': {
    url: 'https://cdn.bfldr.com/WIENNW6Q/as/mfhhx489mbr5mh7j4x7f94g/Ax_3_Domaines?auto=webp&format=png',
    extension: 'png', provider: 'OnTheSnow',
  },
  'cambre-aze': {
    url: 'https://www.trio-pyrenees.com/wp-content/uploads/2026/09/Cambre-d_Aze-26-27web.jpg',
    extension: 'jpg',
  },
  'cauterets': {
    url: 'https://storage.googleapis.com/npy-website-media-prod/Plan_hiver_CAUTERETS_25_26.pdf?v=3',
    extension: 'pdf',
  },
  'font-romeu': {
    url: 'https://pyrenees.media.tourinsoft.eu/upload/Font-Romeu-Pyrenees-2000-plan-pistes.pdf',
    extension: 'pdf',
  },
  'gourette': {
    url: 'https://storage.googleapis.com/npy-website-media-prod/Plan_hiver_GOURETTE_25_26.pdf?v=4',
    extension: 'pdf',
  },
  'grand-tourmalet': {
    url: 'https://legacy.n-py.com/sites/n-py.com/files/2023-12/plan-ski-alpin-tourmalet.pdf',
    extension: 'pdf',
  },
  'guzet': {
    url: 'https://www.tourisme-couserans-pyrenees.com/wp-content/uploads/2025/06/plan-guzet-2024-2025-WEB.pdf',
    extension: 'pdf',
  },
  'la-pierre-saint-martin': {
    url: 'https://pyrenees.media.tourinsoft.eu/upload/La-Pierre-Saint-Martin-plan-pistes-2.pdf',
    extension: 'pdf',
  },
  'les-angles': {
    url: 'https://pass-liberte.lesangles.com/media/v/4c44292296/download/anglesppu/cms/media/Hiver%2026.27/plan-des-pistes-hiver.pdf',
    extension: 'pdf',
  },
  'luchon-superbagneres': {
    url: 'https://www.haute-garonne-montagne.com/wp-content/uploads/2026/12/Luchon-Superbagneres_plan_hiver_2026_2027-scaled.jpg',
    extension: 'jpg',
  },
  'luz-ardiden': {
    url: 'https://legacy.n-py.com/sites/n-py.com/files/2025-11/Plan_hiver_LUZ_ARDIDEN_25_26.pdf',
    extension: 'pdf',
  },
  'peyragudes': {
    url: 'https://storage.googleapis.com/npy-website-media-prod/peyragudes-plan-des-pistes%202025-2026.pdf?v=4',
    extension: 'pdf',
  },
  'porte-puymorens': {
    url: 'https://www.trio-pyrenees.com/wp-content/uploads/2026/11/Plan-des-pistes-Porte-Puymorens-26-27-web.pdf',
    extension: 'pdf',
  },
  'piau-engaly': {
    url: 'https://storage.googleapis.com/npy-website-media-prod/PlanPISTES_PIAU_2025-26_web.pdf?v=4',
    extension: 'pdf',
  },
  'saint-lary': {
    url: 'https://www.altiservice.com/sites/default/files/2025-11/ALT_2025_St-Lary_Hiver_PlanPistes_FR_v5.pdf',
    extension: 'pdf',
  },
  'alpe-huez': {
    url: 'https://www.alpedhuez.com/wp-content/uploads/2026/11/alpedhuez-plan-des-pistes-2026-27.pdf',
    extension: 'pdf',
  },
  'avoriaz': {
    url: 'https://www.morzine-avoriaz.com/app/uploads/2024/06/plan-des-pistes-avoriaz-fr-1-compressed.pdf',
    extension: 'pdf',
  },
  'chamonix': {
    url: 'https://www.compagniedumontblanc.fr/Marketing/brochures/hiver/Plans.pdf',
    extension: 'pdf',
  },
  'courchevel': {
    url: 'https://www.les3vallees.com/media/download/plan-courchevel.pdf',
    extension: 'pdf',
  },
  'la-plagne': {
    url: 'https://www.la-plagne.com/sites/default/files/brochures/pdf/PlanPistesLaPlagne2026_2.pdf',
    extension: 'pdf',
  },
  'les-arcs': {
    url: 'https://www.la-plagne.com/sites/default/files/brochures/pdf/PlanPistesParadiski2026_compressed.pdf',
    extension: 'pdf',
  },
  'les-deux-alpes': {
    url: 'https://www.datocms-assets.com/160388/1747297574-plan_hiver_les2alpes_aeon.pdf?dl=plan_hiver_les2alpes_aeon.pdf',
    extension: 'pdf',
  },
  'meribel': {
    url: 'https://www.les3vallees.com/media/download/plan-meribel.pdf',
    extension: 'pdf',
  },
  'morzine': {
    url: 'https://www.morzine-avoriaz.com/app/uploads/2024/06/dlmorzine-planlegendeh2026-2027-bd.pdf',
    extension: 'pdf',
  },
  'serre-chevalier': {
    url: 'https://www.serre-chevalier.com/sites/default/files/styles/1440_auto/public/2026-11/planpistesserre-chevalier2026-2027.jpg?itok=FYt8ErV-',
    extension: 'jpg',
  },
  'tignes': {
    url: 'https://public.tignes.net/TIGNES.NET/BROCHURES/PLAN_DES_PISTES.pdf',
    extension: 'pdf',
  },
  'val-isere': {
    url: 'https://public.tignes.net/TIGNES.NET/BROCHURES/PLAN_DES_PISTES.pdf',
    extension: 'pdf',
  },
  'val-thorens': {
    url: 'https://ski.valthorens.com/wp-content/uploads/2026/10/Plan3V-2027-675x354-ValTho_PrintOk_compressed.pdf',
    extension: 'pdf',
  },
  'andermatt': {
    url: 'https://cdn.bfldr.com/WIENNW6Q/as/5p9q5mtqsr6pssb7r4b4r6/Andermatt?auto=webp&format=png',
    extension: 'png', provider: 'OnTheSnow',
  },
  'crans-montana': {
    url: 'https://www.crans-montana.ch/img_up/DOCNONPUB/a32e24eaae168cf7ecf9136b1f450ace.CMTC_PlanPistes_2026_compressed.pdf',
    extension: 'pdf',
  },
  'davos-klosters': {
    url: 'https://api.davos.ch/fileadmin/user_upload/dokumente/informieren/Karte_Broschueren/Pistenplan-DKM.pdf',
    extension: 'pdf',
  },
  'grindelwald': {
    url: 'https://www.maennlichen.ch/de/winter/erleben/ski-snowboard.html?file=files%2Fcontent%2Fwinter%2Fski-snowboard%2FPocket-Guide-JSR-2026.pdf',
    extension: 'pdf',
  },
  'laax': {
    url: 'https://s3.onthesnow.com/images/trailmaps/switzerland/laax/20200427114032/xlarge.jpg',
    extension: 'jpg', provider: 'OnTheSnow',
  },
  'saas-fee': {
    url: 'https://www.saas-fee.ch/fileadmin/user_upload/documents/Broschueren/Karten/Erlebniskarte-Winter-26-27-DE_kompr.pdf',
    extension: 'pdf',
  },
  'st-moritz': {
    url: 'https://www.datocms-assets.com/212367/1791292181-web_2026_panoramakarte_corviglia_winter_504x420_karte_vorne.pdf',
    extension: 'pdf',
  },
  'verbier': {
    url: 'https://verbier4vallees.ch/V4V-Website/Documents/Cartes/plan_pistes.pdf',
    extension: 'pdf',
  },
  'zermatt': {
    url: 'https://www.matterhornparadise.ch/ZBAG/17-PDF/flyer/flyer-winter/2025-2026/pisten-map-2025.pdf',
    extension: 'pdf',
  },
  'alta-badia': {
    url: 'https://www.altabadia.org/fileadmin/user_upload/Documenti/Dolomiti_Superski/CARTINA_DSS_Alta_Badia_2025-2026_.pdf',
    extension: 'pdf',
  },
  'bormio': {
    url: 'https://www.bormioski.eu/wp-content/uploads/2025/11/Mappa_2025.pdf',
    extension: 'pdf',
  },
  'breuil-cervinia': {
    url: 'https://cervinia-api.devtherocks.it/wp-content/uploads/2023/10/ESECUTIVO_Cervinia-POSTER-skirama.pdf',
    extension: 'pdf',
  },
  'cortina-ampezzo': {
    url: 'https://cortina.dolomiti.org/wp-content/uploads/2025/12/Cortina_Skimap_2025-2026_web.pdf',
    extension: 'pdf',
  },
  'courmayeur': {
    url: 'https://www.courmayeur-montblanc.com/app/uploads/2022/09/Skirama-comprensorio.pdf',
    extension: 'pdf',
  },
  'livigno': {
    url: 'https://www.livigno.eu/hubfs/Skipass%20Livigno%20mappa%20impianti%20tessera%20%2B%20icone%20A3-2025_2026%20%281%29.pdf',
    extension: 'pdf',
  },
  'madonna-campiglio': {
    url: 'https://www.ski.it/ski/documenti-file/live/Ski_Map_Skiarea.pdf',
    extension: 'pdf',
  },
  'sestriere': {
    url: 'https://www.vialattea.it/wp-content/uploads/2026/10/Skimap-26-27-TOT_V12_21.10.26-1.pdf',
    extension: 'pdf',
  },
  'val-gardena': {
    url: 'https://www.valgardena.it/dl/stchristina/pdf/Winter-ski-map-lifts-dolomites-val-gardena_seiseralm.pdf',
    extension: 'pdf',
  },
  'ischgl': {
    url: 'https://cdn.bfldr.com/WIENNW6Q/as/fg5xkhgjn5g5cc29gvgcrnsf/Ischgl?auto=webp&format=png',
    extension: 'png', provider: 'OnTheSnow',
  },
  'kitzbuhel': {
    url: 'https://www.kitzski.at/media/drucksorten/Winterinfoplan-2026-27-EN.pdf',
    extension: 'pdf',
  },
  'lech-zurs': {
    url: 'https://www.lechzuers.com/media/55487/download/skiguide_2026-2027_screen_en.pdf?v=1',
    extension: 'pdf',
  },
  'mayrhofen': {
    url: 'https://prospekte.mayrhofen.at/uploads/tx_webxbookingemo/ImageStorage/mayrhofen-_223227a4440372307e58171af9a403c4.pdf',
    extension: 'pdf',
  },
  'saalbach-hinterglemm': {
    url: 'https://www.saalbach.com/en/download__9564856',
    extension: 'jpg',
  },
  'solden': {
    url: 'https://ext.soelden.com/oetztal/downloadpdfs/soelden_pistenplan_de.pdf',
    extension: 'pdf',
  },
  'st-anton-arlberg': {
    url: 'https://www.lechzuers.com/media/55487/download/skiguide_2026-2027_screen_en.pdf?v=1',
    extension: 'pdf',
  },
  'zell-am-see': {
    url: 'https://cdn.bfldr.com/WIENNW6Q/as/nt6xrsc5vs2g8zw5ckjr843/Zell_am_See_-_Schmittenhhe?auto=webp&format=png',
    extension: 'png', provider: 'OnTheSnow',
  },
  'fellhorn': {
    url: 'https://storage.tramino.net/ok-bergbahnen/1804728/pano-f-internetportale-logosiegelkreise-131026-rgb-150dpi.jpg',
    extension: 'jpg',
  },
  'garmisch-classic': {
    url: 'https://zugspitze.de/Downloads/%C3%9Cbersichtskarten/Pistenplan_Garmisch-Classic_Legende.pdf',
    extension: 'pdf',
  },
  'nebelhorn': {
    url: 'https://storage.tramino.net/ok-bergbahnen/1804728/pano-f-internetportale-logosiegelkreise-131026-rgb-150dpi.jpg',
    extension: 'jpg',
  },
  'zugspitze': {
    url: 'https://zugspitze.de/Downloads/%C3%9Cbersichtskarten/Pistenplan_Zugspitze_Legende.pdf',
    extension: 'pdf',
  },
  'kranjska-gora': {
    url: 'https://kranjska-gora.si/wp-content/uploads/2020/12/Nova-panoramska-mapa.pdf',
    extension: 'pdf',
  },
  'krvavec': {
    url: 'https://www.rtc-krvavec.si/assets/img/ski-map-krvavec.webp',
    extension: 'webp',
  },
  'vogel': {
    url: 'https://vogel.si/wp-content/uploads/2023/12/Vogel_karta_2023-24_ang.jpg',
    extension: 'jpg',
  },
  'malbun': {
    url: 'https://cdn.bfldr.com/WIENNW6Q/as/gfmx6pg7fj8755c2cjjppww/Malbun?auto=webp&format=png',
    extension: 'png', provider: 'OnTheSnow',
  },
}

const sectors = [
  { id: 'el-ferial', name: 'El Ferial' },
  { id: 'mata-de-haya', name: 'Mata de Haya' },
  { id: 'ezkilzarra', name: 'Ezkilzarra' },
  { id: 'la-contienda', name: 'La Contienda' },
]

export function mapSectors(slug: string) {
  return slug === 'larra-belagua' ? sectors : undefined
}

const contentTypes = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
const maxFileSize = 48 * 1024 * 1024

export function getTrailMap(slug: string): TrailMap | undefined {
  return Object.hasOwn(trailMaps, slug) ? trailMaps[slug] : undefined
}

export async function downloadTrailMap(request: Request<{ slug: string }>, response: Response) {
  const { slug } = request.params
  let trailMap = getTrailMap(slug)
  const sector = mapSectors(slug)?.find(s => s.id === request.query.sector)
  if (request.query.sector !== undefined) {
    trailMap = sector && { url: 'https://www.esquilarrabelagua.com/wp-content/uploads/2023/10/' + sector.id + '.pdf', extension: 'pdf' }
  }
  if (!trailMap) {
    response.status(404).json({ error: 'Plànol no disponible per a aquesta estació' })
    return
  }

  try {
    const upstream = await fetch(trailMap.url, {
      method: request.method === 'HEAD' ? 'HEAD' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
    })
    const contentType = upstream.headers.get('content-type')?.split(';')[0]
    const length = Number(upstream.headers.get('content-length'))
    // A redirect lets the visitor open the original when the file cannot be streamed.
    const validType = contentType === contentTypes[trailMap.extension] || contentType === 'application/octet-stream'
    const empty = upstream.headers.has('content-length') && length === 0
    if (!upstream.ok || !validType || empty || length > maxFileSize) {
      await upstream.body?.cancel()
      response.redirect(trailMap.url)
      return
    }

    response.attachment(`planol-pistes-${sector?.id ?? slug}.${trailMap.extension}`)
    response.type(contentTypes[trailMap.extension])
    response.set('X-Content-Type-Options', 'nosniff')
    if (!upstream.body) {
      response.end()
      return
    }
    // Node fetch returns a Web stream. The DOM and Node declarations differ.
    const stream = upstream.body as Parameters<typeof Readable.fromWeb>[0]
    let size = 0
    await pipeline(Readable.fromWeb(stream), async function* (chunks) {
      for await (const chunk of chunks) {
        size += chunk.length
        if (size > maxFileSize) throw new Error('Map too large')
        yield chunk
      }
    }, response)
  } catch (error) {
    if (!response.headersSent && !response.destroyed) response.redirect(trailMap.url)
    else if (!response.destroyed) response.destroy(error instanceof Error ? error : undefined)
  }
}
