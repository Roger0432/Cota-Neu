# Cota Neu · Fonts de dades

Investigació del 2 de desembre de 2026. Proposta per validar abans de començar la implementació.

**Viabilitat.** És viable oferir previsió meteorològica a les deu estacions i incorporar dades oficials d’FGC allà on hi hagi un part d’hivern vigent. Les proves encara no acrediten un part d’esquí actualitzat i reutilitzable per a totes deu. L’MVP pot cobrir-les totes amb una fitxa i un enllaç oficial, i mostrar les condicions d’esquí quan la font les confirmi.

## 1. FGC · Dades obertes

[Portal i catàleg](https://dadesobertes.fgc.cat/explore/) · [Documentació Explore API 2.1](https://dadesobertes.fgc.cat/api-console/explore/v2.1/) · [Catàleg de la Generalitat](https://territori.gencat.cat/ca/serveis/dades-obertes/)

Els GET provats funcionen sense clau ni pagament. Les metadades confirmen CC BY 4.0 per als conjunts abreujat, de desenvolupadors, d’obertura general, tècnic d’estacions, de meteorologia i de webcams. Cal acreditar FGC, enllaçar la llicència i indicar les transformacions. Per a les imatges o reproductors de tercers, convé enllaçar la càmera i verificar els drets abans d’incrustar-la. Quota anònima, tarifa per a volums superiors i freqüència garantida de publicació pendents de confirmar.

Els identificadors següents s’han consultat via `GET https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets/{id}/records?limit=1`. Recompte de la resposta en el moment de la prova.

| ID del dataset | Registres | Què aporta |
|---|---:|---|
| [estat-d-obertura-de-les-explotacions](https://dadesobertes.fgc.cat/explore/assets/estat-d-obertura-de-les-explotacions/) | 4 | Obertura general, coordenades, hora del part, gruixos min./màx., qualitat, data i gruix de l’última nevada, cel, visibilitat i percentatges de pistes i remuntadors. |
| [estat-obertura-equipaments-turistics-dev](https://dadesobertes.fgc.cat/explore/assets/estat-obertura-equipaments-turistics-dev/api/) | 4 | Temporada, obertura general, activitats, accessos, remuntadors, càmeres i informació meteorològica. Diversos camps contenen JSON serialitzat com a text. |
| [estat-obertura-equipaments-turistics-fgc](https://fgc.opendatasoft.com/explore/assets/estat-obertura-equipaments-turistics-fgc/) | 191 | Estat per equipament o servei, tipus, disponibilitat estacional i marca temporal. La mostra agrupada no contenia un inventari operatiu de pistes d’esquí. |
| [informacio-tecnica-estacions-turistics-dev](https://dadesobertes.fgc.cat/explore/assets/informacio-tecnica-estacions-turistics-dev/export/) | 13 | Inventari de recintes turístics, noms, coordenades, zones, pistes, remuntadors i URL. |
| `pistes-desqui` | 181 | Inventari de pistes, estació, tipus, color, cotes i camp `longitude`. Cal validar la unitat d’aquest camp abans de sumar longituds. |
| [meteo-tim](https://dadesobertes.fgc.cat/explore/assets/meteo-tim/) | 9 | Sensors propis d’FGC amb temperatura, humitat, pressió, vent, coordenades, data i hora de lectura. |
| [webcams-actives-tim](https://dadesobertes.fgc.cat/explore/assets/webcams-actives-tim/) | 21 | Estació, nom de la càmera, estat actiu, URL i coordenades. |

| Estació | ID individual verificat | Files de serveis |
|---|---|---:|
| La Molina | `estat-dels-serveis-explotacio-la-molina` | 70 |
| Boí Taüll | `explotacio-boi-taull` | 15 |
| Espot | `estat-dels-serveis-explotacio-espot` | 0 |
| Port Ainé | `estat-dels-serveis-explotacio-port-aine` | 4 |
| Vallter | `estat-dels-serveis-explotacio-vallter` | 27 |
| Vall de Núria | `estat-dels-serveis-explotacio-vall-de-nuria` | 47 |

El part abreujat i el de desenvolupadors retornaven Vall de Núria, La Molina, Boí Taüll i Vallter. Al de desenvolupadors, els quatre parts portaven `season=summer`. Els gruixos i la qualitat eren nuls als quatre registres del part abreujat. Les últimes actualitzacions dels parts anaven del 25 d’agost al 2 de desembre, tot i que la data de modificació del dataset era del 2 de desembre. Per mesurar frescor, prendre l’hora del part o del sensor i guardar també l’hora de consulta. Verificar amb FGC la discrepància de fus observada: per al mateix part de Núria, el resum publicava `10:54:26+00:00` i el feed de desenvolupadors `10:54:26.712+01:00`.

Petició provada i projecció del JSON real:

```bash
curl -fsS 'https://dadesobertes.fgc.cat/api/explore/v2.1/catalog/datasets/estat-d-obertura-de-les-explotacions/records?limit=10'
```

```json
{
  "total_count": 4,
  "results": [
    {
      "name_bu": "Vall de Núria",
      "last_update": "2026-12-02T10:54:26+00:00",
      "is_open": 1,
      "snow_min_snow": null,
      "snow_max_snow": null,
      "skislopes_open_percentage": "0",
      "skilifts_open_percentage": "100"
    }
  ]
}
```

Contrast durant l’obertura hivernal amb l’Infoneu de [Pirineu365](https://www.pirineu365.cat/) per validar Espot i Port Ainé, la definició d’obertura parcial, la correspondència entre inventari i pistes obertes i els comptatges per dificultat. La mostra no confirma neu nova en finestres de 24/48 hores, km oberts ni tarifes automatitzables.

## 2. Infonieve

El [part públic del Pirineu català](https://www.infonieve.es/parte-de-nieve/pirineo-catalan/) inclou les deu estacions, amb Tavascan alpí i nòrdic en files diferents. Mostra data, obertura, pistes, remuntadors, km i neu. També publica [previsions](https://www.infonieve.es/meteo/pirineo-catalan/) i fitxes amb webcams. Les pàgines HTML es poden consultar sense compte i les dates del part són visibles. No s’ha verificat una cadència garantida.

No s’ha localitzat documentació d’una API pública ni confirmació d’accés sota sol·licitud. Endpoints JSON, autenticació, preus, quotes i drets sobre les dades de tercers queden pendents de confirmació. El [seu avís legal](https://www.infonieve.es/aviso-legal/) exigeix autorització expressa per reutilitzar la informació en altres webs. La consulta del part HTML confirma la cobertura editorial. Cal un acord de reutilització abans d’integrar aquest servei.

## 3. Meteocat · Observacions

[Servei oficial](https://www.meteo.cat/wpweb/serveis/) · [API i estructura XEMA](https://apidocs.meteocat.gencat.cat/documentacio/dades-de-la-xema/) · [Mesurades i exemples JSON](https://apidocs.meteocat.gencat.cat/documentacio/dades-mesurades/)

- **API oficial.** `GET https://api.meteo.cat/xema/v1/estacions/mesurades/{codi}/{any}/{mes}/{dia}` retorna sèries per estació i dia documentades amb codis de variable i marques temporals. Exemple real provat sense clau per a Núria: `https://api.meteo.cat/xema/v1/estacions/mesurades/DG/2026/12/02` ha retornat HTTP 403 i `{"message":"Forbidden"}`. Amb accés, la petició requereix la capçalera `X-Api-Key`. El servei documenta accés gratuït per a ús personal, estudiants, recerca i administració. La idoneïtat d’aquest pla per a una web pública i la quota mensual concreta s’han de confirmar. El límit general documentat és de 1.000 peticions per segon i un excés retorna HTTP 429. [Accés ciutadà](https://apidocs.meteocat.gencat.cat/documentacio/acces-ciutada-i-administracio/) · [Consums](https://apidocs.meteocat.gencat.cat/documentacio/consums/) · [Autenticació](https://apidocs.meteocat.gencat.cat/documentacio/seguretat/)
- **Alternativa de consulta sense clau.** El portal de la Generalitat exposa `/resource/nzvn-apee.json` per a lectures, `/resource/4fb2-n3yi.json` per a variables i `/resource/yqwd-vj5e.json` per a estacions, al domini `analisi.transparenciacatalunya.cat`. El GET de lectures i el de variables han funcionat sense clau ni pagament. Quota anònima i retard de publicació garantits pendents de confirmar. El catàleg remet a la llicència de Meteocat. Cal confirmar els drets de republicació dels camps triats i l’atribució abans de publicar-los a Cota Neu. [Lectures XEMA](https://analisi.transparenciacatalunya.cat/d/nzvn-apee) · [Variables](https://analisi.transparenciacatalunya.cat/d/4fb2-n3yi) · [Estacions](https://analisi.transparenciacatalunya.cat/d/yqwd-vj5e) · [Avís legal](https://www.meteo.cat/wpweb/avis-legal/)
- **Cobertura i freqüència.** XEMA cobreix punts de mesura a Catalunya. Temperatura, vent, precipitació i gruix de neu a terra depenen dels sensors de cada punt. Les bases temporals varien per variable i estació, amb lectures semihoràries com la mostra de Núria. El catàleg també publica agregats diaris i documenta la variable `1602` de neu nova diària. Cal creuar coordenades, cota, sensors actius i qualitat per estació d’esquí. En aquesta fase només s’ha validat l’associació pràctica amb Núria (`DG`, 1.971 m). [Fitxa de Núria](https://www.meteo.cat/observacions/xema/dades?codi=DG) · [Agregats diaris](https://analisi.transparenciacatalunya.cat/d/7bvh-jvq2)

Petició i resposta reals del portal de la Generalitat. La variable `38` és el gruix de neu a terra en centímetres. La lectura correspon al sensor de Núria. La mostra no inclou `codi_estat`, de manera que la validació no es pot donar per confirmada a partir d’aquesta fila.

```bash
curl -fsS 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?codi_estacio=DG&codi_variable=38&$order=data_lectura%20DESC&$limit=1'
```

```json
[
  {
    "id": "DG380212261700",
    "codi_estacio": "DG",
    "codi_variable": "38",
    "data_lectura": "2026-12-02T17:00:00",
    "valor_lectura": "5",
    "codi_base": "SH"
  }
]
```

## 4. Open-Meteo · Previsió i estimacions

[Documentació Forecast API](https://open-meteo.com/en/docs) · [Plans i límits](https://open-meteo.com/en/pricing) · [Condicions](https://open-meteo.com/en/terms)

El GET `https://api.open-meteo.com/v1/forecast` és gratuït i sense clau per a ús no comercial. El pla obert publica límits de 600 crides/minut, 5.000/hora, 10.000/dia i 300.000/mes. Algunes peticions compten com més d’una crida segons variables, dies i ubicacions. L’accés comercial té plans de pagament i usa `customer-api.open-meteo.com` amb `apikey`. Les dades s’ofereixen sota CC BY 4.0 i requereixen atribució. Les condicions del servei gratuït limiten l’ús de l’endpoint a finalitats no comercials.

Per coordenades pot donar cobertura a les deu estacions. S’ha provat un punt a La Molina basat en la ubicació de la webcam Cap de Comella Inferior d’FGC. Les sèries inclouen temperatura, vent, precipitació, nevada, gruix estimat i visibilitat, segons el model triat. La cadència de les noves prediccions depèn del model. Per exemple, ICON s’actualitza cada 1–6 hores segons la variant. Les dades horàries són passos del model. El bloc `current` és una estimació amb resolució de 15 minuts, i l’hora retornada és l’hora de validesa. Per interpretar el gruix en terreny de muntanya, mostrar la cota associada a la resposta. 

```bash
curl -fsS 'https://api.open-meteo.com/v1/forecast?latitude=42.33504&longitude=1.936987&current=temperature_2m,wind_speed_10m&hourly=snowfall,snow_depth,visibility&forecast_hours=2&timezone=Europe%2FMadrid'
```

Fragment del JSON real. El punt retornat va ser 42,34° N i 1,9399996° E, amb elevació de 1.659 m.

```json
{
  "timezone": "Europe/Madrid",
  "current": {
    "time": "2026-12-02T19:00",
    "interval": 900,
    "temperature_2m": 1.3,
    "wind_speed_10m": 2.2
  },
  "hourly_units": {"time": "iso8601", "snowfall": "cm", "snow_depth": "m", "visibility": "m"},
  "hourly": {
    "time": ["2026-12-02T19:00", "2026-12-02T20:00"],
    "snowfall": [0.0, 0.0],
    "snow_depth": [0.0, 0.0],
    "visibility": [10700.0, 12720.0]
  }
}
```

Per repetir els GET d’aquesta pàgina a **Windows PowerShell**, substituir `curl` per `curl.exe` i mantenir les cometes simples, especialment quan hi ha paràmetres `$order` i `$limit`. A **Linux**, fer servir `curl` tal com apareix als exemples.

## 5. Altres fonts oficials i alternatives

| Estació o font | Evidència publicada | Ús inicial |
|---|---|---|
| [Baqueira Beret](https://www.baqueira.es/) | L’operador documenta l’estat de pistes i la meteo en directe a l’app oficial. [Publicació de l’operador](https://baqueira-static.s3.eu-south-2.amazonaws.com/pro/2025-12/BAQUEIRA%2066%20web_0.pdf?VersionId=kNBz_UkXLkt3qGX1TI5jN8hVWOWRYb1p#page=79) | Enllaç oficial. Part web directe i feed autoritzat pendents de confirmar. |
| [Masella · Infoneu](https://www.masella.com/ca/infoneu_pdf) | Part en PDF amb pistes, sectors, remuntadors i meteo. Els gruixos poden faltar. | Enllaç al part oficial. |
| [Port del Comte · Pistes](https://portdelcomte.net/pistes/) | Inventari web amb nom, tipus i estat de cada pista. | Enllaç llistat oficial. |
| [Tavascan · Butlletí](https://www.tavascan365.com/estacio-de-muntanya-de-tavascan/butlleti-informatiu/) | Data, obertura alpina i nòrdica, gruix, qualitat i equipaments. El butlletí consultat encara mostrava el final de temporada del 7 d’abril. | Enllaç oficial i indicador d’antiguitat si s’arriba a integrar. El total nòrdic pertany a un domini diferent de l’alpí. |
| [Ara Lleida · Estat de la neu](https://esqui.aralleida.cat/) | El Patronat de Turisme publica pistes obertes i gruix i qualitat de neu amb informació d’ACEM. Inclou Baqueira, Port del Comte i Tavascan. | Bona via per investigar un únic feed autoritzat per a diverses estacions. La cobertura de Masella per aquesta via queda pendent. |

Per a aquestes cinc fonts s’han localitzat canals de consulta pública. No s’han verificat una API documentada, autenticació, costos o quotes de consum automatitzat, llicències de republicació ni freqüències garantides. Les pàgines i el PDF són exemples de contingut, amb disponibilitat i dates variables. Per valorar extracció futura, comprovar les condicions de cada operador i demanar un feed o permís explícit quan calgui. Els forfets i webcams es poden presentar inicialment com a enllaços a les fitxes oficials. El preu pot dependre de la data i la modalitat.

## Proposta per a l’MVP

1. **Previsió per a les deu estacions amb Open-Meteo.** Validar una coordenada i una cota representatives per fitxa. Consultar cada hora com a punt de partida i desar el resultat. Amb deu ubicacions separades serien 240 peticions HTTP diàries abans de ponderar-ne el consum. Identificar hora de validesa, cota, font i caràcter modelitzat.
2. **Comunicats oficials amb FGC.** Utilitzar el part d’hivern i l’inventari tècnic per a les sis estacions segons disponibilitat. Provar una consulta cada 30 minuts si la quota ho permet, amb espera progressiva davant HTTP 429. Validar els sis parts durant una jornada d’obertura abans de prometre cobertura operativa. A les quatre estacions restants, mostrar previsió, enllaç oficial i «Part d’esquí no disponible» fins a disposar d’una font amb permís de reutilització.
3. **Observacions XEMA com a millora.** Afegir-les quan estiguin confirmats els drets d’ús i la correspondència dels sensors. Mostrar nom, cota i hora del sensor. Un gruix mesurat en un punt no descriu els gruixos mínim i màxim de les pistes.
4. **Dades absents, antigues i històric.** Conservar `null` quan falta un valor i mantenir el zero explícit. Mostrar la font i l’antiguitat de l’últim registre vàlid, i evitar interpretar un part d’estiu com a obertura d’esquí. En cas d’error, conservar la darrera dada vàlida amb l’avís corresponent. Desar canvis amb el seu temps de referència i deduplicar per estació, font, tipus i identificador o temps del registre. Calcular percentatges i km només si el denominador i l’inventari corresponen al mateix domini i al mateix període.
