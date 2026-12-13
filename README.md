# Beauty Market Intelligence

**International trade analytics | End-to-end data analytics & business intelligence**

[English](README.md) · [Español](README_ES.md)

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![SQL](https://img.shields.io/badge/SQL-0F172A) ![DuckDB](https://img.shields.io/badge/DuckDB-FFF000?logo=duckdb&logoColor=black) ![Parquet](https://img.shields.io/badge/Parquet-0D9488) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

## Project overview

**Where is international beauty trade growing, which markets are leading it, and which product categories deserve closer commercial attention?**

This independent project transforms official UN Comtrade data into an interactive market intelligence dashboard for cosmetics, fragrances and personal care products. It is designed to support market research, supplier discovery and the prioritization of export-market opportunities.

| Records processed | Reporting countries and territories | Product categories | Data period |
| :---: | :---: | :---: | :---: |
| **3,330,152** | **144** | **6** | **Jan 2020 – Oct 2026** |

## Key business results

| Indicator | Finding |
|---|---|
| **+49.2%** | Import value growth from 2020 to 2025, from USD 85.82B to USD 128.07B. |
| **+37.4%** | Export value growth over the same period, from USD 111.48B to USD 153.21B. |
| **+11.76%** | Hair care recorded the highest comparable import growth among the six categories in 2026. |

*Historical growth is based on a fixed panel of 52 reporting economies. The 2026 result uses matched observations from the available months through October, compared with the corresponding observations in 2025. All monetary values are in current USD.*

### 🌐 Explore the interactive dashboard

[**Launch Beauty Market Intelligence →**](https://camilalealle.github.io/beauty-market-intelligence/dashboard_web/global_trade/)
![Beauty Market Intelligence Overview](images/overview_en.png)

The bilingual (English/Spanish), responsive dashboard covers seven analytical views: overview, historical trends, countries, growth, trade flows, product categories, and data quality and methodology. Interactive maps, rankings, a Sankey diagram and product-level visualizations support exploration by year and other relevant filters.

## Key findings & business implications

| Finding | Business implication |
|---|---|
| The United States led eligible importers in 2025 (USD 18.68B), while France led eligible exporters (USD 25.49B). | Benchmark major destination markets and established export hubs. |
| Germany recorded the largest absolute import increase among eligible comparable markets in 2025: USD 2.11B (+23.46%). | Prioritize Germany for deeper demand, competition and market-access research. |
| France supplied five of the ten largest eligible bilateral import routes in 2025. | Examine supplier networks and established distribution corridors. |
| Comparable imports rose 8.13% and exports 7.90% in 2026; hair care led import growth. | Monitor emerging category demand using comparable periods rather than incomplete annual totals. |

## Market Intelligence Visualizations

### Market Growth and Emerging Opportunities

![Market Growth Analysis](images/market_growth_en.png)

### International Trade Flows

![International Trade Flows](images/trade_flows_en.png)

### Business recommendations

- Screen promising markets by combining import value, absolute growth and relative growth; validate demand with local retail and regulatory data.
- Benchmark supplier relationships in leading markets before assessing distribution or sourcing strategies.
- Investigate fast-growing categories alongside large established categories, accounting for margins, competition and market-access costs before making investment decisions.

## Data & methodology

**Source:** [UN Comtrade](https://comtradeplus.un.org/) — monthly international merchandise trade, six four-digit HS headings: 3303, 3304, 3305, 3306, 3307 and 3401.

- **Coverage:** 146 reporting entities including two regional aggregates (EU and ASEAN), excluded from global summaries; 144 individual countries and territories.
- **Comparability:** a fixed 52-reporter panel for 2020–2025; matched country–month–category observations for year-over-year growth, including partial 2026. Rankings use eligible reporters with twelve reported months for the selected annual flow.
- **Quality controls:** 806 downloaded batches; 9,098 of 9,099 inventoried reporter-months retrieved (99.989%); zero duplicate records and missing monetary values in the extraction. National totals and bilateral sums reconciled within USD 1 in 101,589 of 101,603 groups (99.9862%).
- **Aggregation:** reported world totals are used for national trade indicators; bilateral records are used for partner analysis. Imports and exports are not added into a single market-size figure.

## Analytical workflow & technical architecture

```text
UN Comtrade REST API
        ↓
Python · Pandas — extraction, cleaning and validation
        ↓
Parquet — country/year storage
        ↓
DuckDB · SQL — dimensional model and commercial indicators
        ↓
JSON — dashboard-ready data
        ↓
HTML · CSS · JavaScript — bilingual interactive dashboard
```

I designed the data acquisition, validation, dimensional model, SQL indicators and analytical methodology, and defined the business questions and dashboard requirements. AI-assisted frontend development translated the prepared data into an interactive visualization experience.

## Project files

| File / directory | Purpose |
|---|---|
| `02_un_comtrade_pipeline.ipynb` | API extraction, quality checks, modeling and incremental-update logic. |
| `03_trade_dashboard.ipynb` | Analytical exports and dashboard data preparation. |
| `data/raw/comtrade/` | Local raw Parquet files and availability inventory. |
| `data/processed/comtrade.duckdb` | Local analytical database. |
| [`dashboard_web/global_trade/`](dashboard_web/global_trade/) | Interactive trade dashboard and prepared JSON files. |

### Reproduce locally

Use Python with `pandas`, `requests`, `python-dotenv`, `pyarrow`, `duckdb` and Jupyter. Configure your own `COMTRADE_API_KEY` in a local `.env` file (never commit credentials). Run the pipeline and dashboard-export notebook stages in order to regenerate data if necessary. To view the prepared dashboard, run `python -m http.server 8123 --directory dashboard_web/global_trade` from the repository root, then open `http://localhost:8123/`.

## Limitations & future improvements

The data measure reported international trade, not retail sales, consumption or profitability. Coverage varies by year; eligible samples are not necessarily representative of the entire world. Values are nominal USD, not inflation-adjusted. Four HS revisions are present; full cross-version scope equivalence has not been independently verified. One inventoried month for Grenada was not retrieved and 14 reconciliation differences remain documented. The selected headings include some products beyond cosmetics alone.

**Version 1.0:** data snapshot through October 2026. Incremental change detection and selective download logic are prepared; end-to-end automated refresh remains a future improvement.

## About the author

**Camila Leal Ledesma** — Production Engineer | Data Analyst | Business Intelligence & Commercial Analytics

[GitHub](https://github.com/camilalealle) · [Portfolio](https://camilalealle.github.io/)
