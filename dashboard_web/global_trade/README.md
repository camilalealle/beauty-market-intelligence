# Global Trade Analytics

Static dashboard on international beauty and personal care trade (UN Comtrade). Plain HTML, CSS and JavaScript modules: no build step, no keys, no database connection. Works on GitHub Pages as is.

## Run locally

```
cd dashboard_web/global_trade
python -m http.server 8000
```

Open http://localhost:8000. Opening `index.html` from disk does not work, because browsers block data loading there.

## Structure

Seven tabs: Overview (the answers at a glance), Evolution, Countries, Growth, Trade flows, Categories, and Data and method. Each tab has a title with its conclusion, its own filters and a collapsible note per chart. Trade flows ends with Bilateral trade composition: the six product categories traded between an origin and a destination, in US dollars and as a share of that relationship.

| Path | Purpose |
|---|---|
| `index.html` | Page shell |
| `assets/js/main.js` | Navigation, language and theme; filters are stored in the URL, so any view can be shared |
| `assets/js/data.js` | Loads the current files listed in `DATA_DICTIONARY.md`. `trade_partners/{id}.json` is read only when the composition chart needs that country, and kept for the visit |
| `assets/js/model.js` | All calculations, without any interface code |
| `assets/js/dashboard.js` | The tabs: titles, filters and panels |
| `assets/js/viz.js` | Charts: lines, columns, world map, ranking by year, bubbles, before and after, treemap, Sankey, horizontal bars |
| `assets/js/ui.js`, `format.js` | Components and number formats |
| `assets/js/i18n.js`, `i18n.es.js` | Interface language (EN, ES) and Spanish texts |
| `assets/vendor/`, `assets/fonts/` | D3, TopoJSON, country outlines and Archivo, served locally (see `LICENSES.txt`) |
| `data/` | Pipeline output. Read only |

`assets/js/views/`, `assets/js/charts.js` and `assets/js/metrics.js` belong to the previous version. They are not loaded, and they depend on data files that are no longer valid.

## Editing the code

`index.html` adds a version (`?v=`) to the stylesheet and to every module. Change it in all those lines after editing a file, so browsers do not mix old and new copies.

## Colours

Petrol `#0F172A`, turquoise `#0D9488`, blue `#2563EB`, white and light grey, defined at the top of `styles.css`. Blue is always imports and turquoise is always exports, except in the Sankey of all countries, where colour identifies four large suppliers. Grey marks decreases. The partial year is always textured.

## Updating the data

Replace the files in `data/` and keep their names. `generated_at` in `metadata.json` versions every request, so it must change with each export. `default_year` and `partial_year` set the year of the overview and the partial year.

## Languages

English is the default; the choice is stored in the browser. The English text in the code is the translation key: write `t('Text')` or ``t`Text with ${value}` ``, then add the same key to `i18n.es.js` (`{0}`, `{1}`... are the values). Country names go through `place()`. A missing Spanish text is shown in English and reported in the browser console.

## Calculation rules

- **2020-2025 trend**: fixed group of 52 countries (`historical_trend.json`).
- **Growth**: precomputed by the pipeline on equivalent countries and months. By country, full years need twelve comparable months.
- **Change since 2020 by country**: values of `country_rankings.json`, only for countries ranked in both years.
- **Rankings**: only countries with twelve months of data. Countries that last imported over $1B and cannot be ranked are named above the ranking.
- **Trade routes**: imports declared by the buyer. UN residual codes such as "Areas, nes" are left out.
- **Bilateral composition**: from `trade_partners/`, by category. Imports are read from the destination and exports from the origin; the two are never added. A year counts only when the relationship has records in all twelve months, as in `top_relationships.json`, whose totals it matches. A category without records shows "No records declared", never zero, and a category with fewer months is marked; shares are of the declared value available. The European Union and ASEAN are left out. Years: 2020-2025, January-August 2026 (each of those eight months needed) and All years, with the rule of the routes (declaring country complete in every year).
- **2026**: growth against the same months of 2025 (`comparable_annual.json`, `category_growth.json`, `country_growth.json`). Countries and Trade flows also show January-August 2026, the months the largest reporters share: only countries with data in each of those eight months are ranked and mapped (values from `global_overview.json`, read when 2026 is first selected), and routes need imports in each of them (the 2026 rows of `top_relationships.json`, same query restricted to January-August). It is labelled partial, never joined to the 2020-2025 line or to All years, and not compared with a full year.
- **All years**: Countries and Trade flows add the current dollars of 2020-2025 only for countries (or importers) with twelve months of data in every one of those years; the countries left out are named. Data and method counts the years each country reported, 2020-2026. Categories has no such option: each year compares a different group of countries, so their values cannot be added.
- **Coverage**: `coverage_annual.json` (102 reporters in 2025, 87 in 2026 so far). The number of countries compared in a growth rate is smaller and comes from each file.
- Findings describe the figures and never state causes, forecasts or recommendations.
