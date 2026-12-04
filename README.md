# Cota Neu

Estat de les pistes i previsió meteorològica de deu estacions del Pirineu català. L’aplicació combina els comunicats d’FGC, quan són vigents, amb la previsió d’Open-Meteo. El mapa interactiu situa les deu estacions sobre OpenStreetMap. Les càmeres disponibles s’obren al web del proveïdor. Les fitxes permeten descarregar el plànol oficial de cada estació en PDF o JPG.

## Arrencada a Windows

Cal Node.js 24 i npm. Obre dues terminals a l’arrel del repositori.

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

- **Open-Meteo** proporciona la previsió de cinc dies en un punt per estació. Les cotes i temperatures del model poden diferir entre sectors. La data meteorològica és l’hora de validesa retornada pel model. Sis punts provenen de l’inventari d’FGC i els altres quatre aproximen les zones de base.
- **FGC Dades Obertes** proporciona els comunicats d’hivern i les càmeres. Un part de més de 36 hores deixa d’informar de l’estat actual. El percentatge de pistes obertes prové del resum oficial; el nombre de pistes i remuntadors oberts i els quilòmetres esquiables es calculen a partir del part detallat.
- **OpenStreetMap** proporciona els mosaics del mapa. El navegador els carrega només quan es visita la pàgina «Mapa» i mostra l’atribució al mateix mapa.
- **Disponibilitat.** El backend consulta cada font a demanda quan la seva memòria cau caduca, o quan rep una crida autoritzada de programació. Si una consulta falla, el procés conserva l’última resposta vàlida en memòria mentre continuï actiu. A Vercel, cada instància té la seva pròpia memòria cau.

[Investigació i condicions de les fonts](docs/data-sources.md)

Les fotografies de les fitxes són a `frontend/public/resort-photos/`, amb un fitxer per estació. Els crèdits es mostren al final de cada fitxa.

## Desplegament a Vercel

Crea dos projectes de Vercel des del mateix repositori.

1. **API** amb directori arrel `backend`. Vercel detecta Express a `src/app.ts`. Comprova que [la ruta de salut de l’API](https://cota-neu-kww8.vercel.app/api/health) respon amb `{"status":"ok"}`.
2. **Web** amb directori arrel `frontend`. El fitxer `frontend/vercel.json` envia les peticions a `/api/` al domini públic de l’API, `cota-neu-kww8.vercel.app`. Si canvies el domini de l’API, actualitza la destinació d’aquesta regla.
3. Deixa `VITE_API_ORIGIN` sense configurar per fer servir la regla de Vercel. Si vols cridar l’API directament des d’un altre domini, defineix `VITE_API_ORIGIN` al frontend i `FRONTEND_ORIGIN` al backend amb els orígens corresponents, sense cap ruta.

Pots activar l’actualització periòdica configurant la variable de repositori de GitHub `COTA_NEU_SYNC_URL` amb l’URL completa de `/api/refresh` i el secret `CRON_SECRET` amb el mateix valor que a Vercel. El workflow queda programat dos cops per hora i també admet execució manual. GitHub pot endarrerir les execucions programades.

[Express a Vercel](https://vercel.com/docs/frameworks/backend/express)
