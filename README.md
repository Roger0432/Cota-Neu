# Cota Neu

Catàleg dels Pirineus i els Alps amb part de pistes i previsió meteorològica de deu estacions del Pirineu català. L’aplicació llegeix els parts dels webs oficials i els combina amb la previsió d’Open-Meteo. El mapa interactiu situa les deu estacions sobre OpenStreetMap. Les càmeres disponibles s’obren al web del proveïdor. Les fitxes permeten descarregar el plànol oficial de cada estació en PDF o JPG.

## Arrencada a Windows

Cal Node.js 24, npm i Google Chrome per a les pàgines dinàmiques. Si tens Chromium en un altre directori, defineix `CHROME_PATH` amb la ruta de l’executable. A Linux el backend inclou Chromium per defecte. Obre dues terminals a l’arrel del repositori.

**Terminal de l’API**

```powershell
cd backend
npm ci
npm run dev
```

**Terminal del frontend**

```powershell
cd frontend
npm ci
npm run dev
```

Obre [Cota Neu en local](http://localhost:5173/). Vite redirigeix les crides a `/api` al port 3000. Pots comprovar l’API a [localhost:3000/api/health](http://localhost:3000/api/health).

Per a l'ús habitual en local no cal crear cap fitxer `.env`. Si necessites configurar variables com `PORT`, `FRONTEND_ORIGIN` o `CRON_SECRET`, les pots afegir a un fitxer `.env` a l'arrel del repositori.

## Fonts i actualització

- **Part d’esquí.** El backend consulta cada web oficial amb una memòria cau independent de 25 minuts. Playwright llegeix el contingut que genera JavaScript a Pirineu365 i Baqueira. Cheerio processa l’HTML de Port del Comte, Tavascan i la portada de Masella, que conserva el resum d’avui quan l’Infoneu ja anuncia demà. La fitxa enllaça la pàgina d’on s’ha extret el part.
- **Vigència.** Els parts amb hora caduquen al cap de 36 hores. Els que només tenen data es mostren durant aquell dia a Catalunya. Si falla una font es conserva l’última lectura vàlida de la instància fins que caduqui. Un web inaccessible o un canvi de format pot deixar una estació sense part. Quan el web de Baqueira o Port del Comte falla o caduca, es comprova el part alpí de [Neu de Lleida](https://esqui.aralleida.cat/). Les sis estacions de Pirineu365 tenen com a segona opció el part d’hivern d’FGC Dades Obertes. A Tavascan els avisos explícits de tancament alpí de tota la temporada es conserven fins al 30 de juny, sense arrossegar les lectures diàries ni els recomptes nòrdics.
- **Temps.** Es prioritzen les observacions de la cota més baixa disponible al part. Open-Meteo proporciona l’estimació quan falta una observació i la previsió de cinc dies a la cota del model. Si falta el gruix del part, la fitxa identifica el gruix estimat sobre el terreny a la cota del model. Els valors de la taula de previsió corresponen a la nevada diària.
- **Altres fonts.** FGC Dades Obertes proporciona les webcams. Sis coordenades provenen de l’inventari d’FGC. El mapa utilitza OpenStreetMap.

El catàleg en preparació es defineix a `frontend/src/zones.ts`. Es pot obrir una zona amb `/?zona=andorra` o `/?zona=alps-francesos`. La selecció es recorda al navegador. Només les estacions de Catalunya disposen de dades, fitxa i marcador al mapa.

La consulta d’una fitxa només llegeix el part de l’estació seleccionada. El navegador reutilitza el llistat durant tres minuts en la mateixa pestanya. Per provar els lectors sense connexió, executa `npm test` dins de `backend`.

[Investigació inicial de fonts i condicions](docs/data-sources.md)

## Desplegament a Vercel

Crea dos projectes de Vercel des del mateix repositori.

1. **API** amb directori arrel `backend`. Vercel detecta Express a `src/app.ts`. Comprova que [la ruta de salut de l’API](https://cota-neu-kww8.vercel.app/api/health) respon amb `{"status":"ok"}`.
2. **Web** amb directori arrel `frontend`. El fitxer `frontend/vercel.json` envia les peticions a `/api/` al domini públic de l’API, `cota-neu-kww8.vercel.app`. Si canvies el domini de l’API, actualitza la destinació d’aquesta regla.
3. Deixa `VITE_API_ORIGIN` sense configurar per fer servir la regla de Vercel. Si vols cridar l’API directament des d’un altre domini, defineix `VITE_API_ORIGIN` al frontend i `FRONTEND_ORIGIN` al backend amb els orígens corresponents, sense cap ruta.

Pots activar l’actualització periòdica configurant la variable de repositori de GitHub `COTA_NEU_SYNC_URL` amb l’URL completa de `/api/refresh` i el secret `CRON_SECRET` amb el mateix valor que a Vercel. El workflow queda programat dos cops per hora i també admet execució manual. GitHub pot endarrerir les execucions programades.

[Express a Vercel](https://vercel.com/docs/frameworks/backend/express)
