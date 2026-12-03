# Cota Neu

Estat de les pistes i previsió meteorològica de deu estacions del Pirineu català. L’aplicació combina els comunicats d’FGC, quan són vigents, amb la previsió d’Open-Meteo. Les càmeres disponibles s’obren al web del proveïdor. Les fitxes permeten descarregar el plànol oficial de cada estació en PDF o JPG. Els favorits es desen al navegador i es mostren primer al tauler.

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

### PostgreSQL amb Docker

Amb Docker disponible, des de l’arrel del repositori copia `.env.example` a `.env`. Canvia la contrasenya de PostgreSQL tant a `POSTGRES_PASSWORD` com a `DATABASE_URL`. Codifica els caràcters reservats de la contrasenya dins de la URL. Arrenca PostgreSQL, espera que el contenidor estigui saludable i aplica la migració.

```powershell
Copy-Item .env.example .env
docker compose up -d db
docker compose ps
cd backend
npm run db:migrate
```

Reinicia l’API perquè carregui les variables noves. El volum conserva les dades quan s’atura el contenidor. Amb `DATABASE_URL` buida, l’aplicació funciona en local amb una memòria cau que es perd en reiniciar l’API.

## Fonts i actualització

- **Open-Meteo** proporciona la previsió de cinc dies en un punt per estació. Les cotes i temperatures del model poden diferir entre sectors. La data meteorològica és l’hora de validesa retornada pel model. Sis punts provenen de l’inventari d’FGC i els altres quatre aproximen les zones de base.
- **FGC Dades Obertes** proporciona els comunicats d’hivern i les càmeres. Un part de més de 36 hores deixa d’informar de l’estat actual. En aquesta primera versió, «pistes obertes» i «remuntadors oberts» són percentatges oficials quan la font els publica.
- **Disponibilitat.** El backend consulta cada font a demanda quan la seva memòria cau caduca, o quan rep una crida autoritzada de programació. Si una consulta falla, conserva la darrera resposta vàlida si en té una. PostgreSQL emmagatzema l’última resposta per font entre reinicis.

[Investigació i condicions de les fonts](docs/data-sources.md)

## Desplegament a Vercel i Supabase

Crea dos projectes de Vercel des del mateix repositori.

1. **API** amb directori arrel `backend`. Vercel detecta Express a `src/app.ts`. Aplica `backend/migrations/001_source_snapshots.sql` des de l’editor SQL de Supabase. Configura `DATABASE_URL` al projecte de l’API amb la URI del pooler en mode transacció i SSL. Defineix `FRONTEND_ORIGIN` amb l’origen públic del frontend, per exemple `https://www.exemple.cat`, sense barra final.
2. **Web** amb directori arrel `frontend`. Defineix `VITE_API_ORIGIN` amb l’origen de l’API, per exemple `https://cota-neu-api.vercel.app`. Afegeix el domini a aquest projecte. Si canvies el domini, actualitza també `FRONTEND_ORIGIN` i torna a desplegar l’API.

Pots activar l’actualització periòdica configurant la variable de repositori de GitHub `COTA_NEU_SYNC_URL` amb l’URL completa de `/api/refresh` i el secret `CRON_SECRET` amb el mateix valor que a Vercel. El workflow queda programat dos cops per hora i també admet execució manual. GitHub pot endarrerir les execucions programades.

[Express a Vercel](https://vercel.com/docs/frameworks/backend/express) · [Connexió a Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
