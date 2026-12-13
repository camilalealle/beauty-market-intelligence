# Beauty Market Intelligence

**Inteligencia de mercados y comercio internacional | Análisis de datos y Business Intelligence de extremo a extremo**

[English](README.md) · [Español](README_ES.md)

![Python](https://img.shields.io/badge/Python-3776AB?logo=python&logoColor=white) ![SQL](https://img.shields.io/badge/SQL-0F172A) ![DuckDB](https://img.shields.io/badge/DuckDB-FFF000?logo=duckdb&logoColor=black) ![Parquet](https://img.shields.io/badge/Parquet-0D9488) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

## Descripción del proyecto

**¿Dónde está creciendo el comercio internacional de la belleza, qué mercados lo lideran y qué categorías merecen mayor atención comercial?**

Este proyecto independiente transforma datos oficiales de UN Comtrade en un dashboard interactivo de inteligencia de mercados sobre cosméticos, fragancias y productos de cuidado personal. Su propósito es apoyar la investigación de mercados, la identificación de proveedores y la priorización de oportunidades de exportación.

| Registros procesados | Países y territorios reportantes | Categorías | Periodo analizado |
| :---: | :---: | :---: | :---: |
| **3.330.152** | **144** | **6** | **Ene 2020 – oct 2026** |

## Principales resultados comerciales

| Indicador | Hallazgo |
|---|---|
| **+49,2 %** | Crecimiento del valor importado entre 2020 y 2025, de USD 85.820 millones a USD 128.070 millones. |
| **+37,4 %** | Crecimiento del valor exportado en el mismo periodo, de USD 111.480 millones a USD 153.210 millones. |
| **+11,76 %** | El cuidado capilar registró el mayor crecimiento comparable de importaciones entre las seis categorías en 2026. |

*La evolución histórica corresponde a una muestra constante de 52 economías reportantes. El resultado de 2026 compara observaciones equivalentes de los meses disponibles hasta octubre con sus correspondientes observaciones de 2025. Todos los valores monetarios están expresados en dólares corrientes.*

### 🌐 Explora el dashboard interactivo

[**Acceder a Beauty Market Intelligence →**](https://camilalealle.github.io/beauty-market-intelligence/dashboard_web/global_trade/)
![Panorama de Beauty Market Intelligence](images/overview_es.png)

El dashboard bilingüe (español e inglés), adaptable a dispositivos móviles, cuenta con siete perspectivas analíticas: panorama, evolución, países, crecimiento, flujos comerciales, categorías y datos y método. Incluye mapas interactivos, rankings, un diagrama Sankey y visualizaciones por producto, con filtros temporales y otros filtros pertinentes.

## Hallazgos e implicaciones comerciales

| Hallazgo | Implicación comercial |
|---|---|
| Estados Unidos lideró las importaciones entre los reportantes elegibles en 2025 (USD 18.675 millones), mientras Francia lideró las exportaciones (USD 25.489 millones). | Identificar destinos prioritarios y referentes exportadores consolidados. |
| Alemania registró el mayor incremento monetario de importaciones entre los mercados comparables elegibles en 2025: USD 2.106 millones (+23,46 %). | Priorizar Alemania para investigar demanda, competencia y condiciones de acceso al mercado. |
| Francia fue proveedor en cinco de las diez mayores rutas bilaterales de importación elegibles en 2025. | Examinar redes de proveedores y corredores de distribución consolidados. |
| En 2026, las importaciones comparables aumentaron un 8,13 % y las exportaciones un 7,90 %; el cuidado capilar lideró el crecimiento de importaciones. | Monitorear el dinamismo de las categorías mediante periodos comparables, sin mezclar años completos y parciales. |

## Visualizaciones de inteligencia de mercados

### Crecimiento comercial y oportunidades emergentes

![Análisis de crecimiento comercial](images/market_growth_es.png)

### Flujos comerciales internacionales

![Flujos comerciales internacionales](images/trade_flows_es.png)

### Recomendaciones de negocio

- Evaluar mercados potenciales combinando valor importado, crecimiento absoluto y relativo; contrastar la demanda con información minorista y regulatoria local.
- Analizar las relaciones con proveedores en los mercados líderes antes de evaluar estrategias de distribución o abastecimiento.
- Investigar las categorías de mayor crecimiento junto con las de mayor tamaño, considerando márgenes, competencia y costes de acceso antes de tomar decisiones de inversión.

## Datos y metodología

**Fuente:** [UN Comtrade](https://comtradeplus.un.org/) — comercio internacional mensual de mercancías, seis partidas de cuatro dígitos del Sistema Armonizado: 3303, 3304, 3305, 3306, 3307 y 3401.

- **Cobertura:** 146 entidades reportantes, incluidos dos agregados regionales (Unión Europea y ASEAN), excluidos de los resúmenes globales; 144 países y territorios individuales.
- **Comparabilidad:** muestra fija de 52 reportantes para 2020–2025; observaciones equivalentes por país, mes y categoría para las variaciones interanuales, incluido 2026 parcial. Los rankings anuales utilizan reportantes elegibles con doce meses reportados para el flujo seleccionado.
- **Calidad:** 806 lotes descargados; 9.098 de 9.099 combinaciones reportante-mes del inventario recuperadas (99,989 %); cero registros duplicados y valores monetarios faltantes en la extracción. Los totales nacionales y las sumas bilaterales conciliaron con una tolerancia de USD 1 en 101.589 de 101.603 grupos (99,9862 %).
- **Agregación:** los totales declarados al mundo se utilizan para los indicadores nacionales y los registros bilaterales para analizar socios comerciales. No se suman importaciones y exportaciones como una única medida del tamaño del mercado.

## Flujo analítico y arquitectura técnica

```text
API REST de UN Comtrade
        ↓
Python · Pandas — extracción, limpieza y validación
        ↓
Parquet — almacenamiento por país y año
        ↓
DuckDB · SQL — modelo dimensional e indicadores comerciales
        ↓
JSON — datos preparados para visualización
        ↓
HTML · CSS · JavaScript — dashboard interactivo bilingüe
```

Diseñé la extracción, la validación, el modelo dimensional, los indicadores SQL y la metodología analítica, además de definir las preguntas de negocio y los requisitos del dashboard. El desarrollo del frontend asistido por IA permitió convertir los datos preparados en una experiencia de visualización interactiva.

## Archivos del proyecto

| Archivo / directorio | Propósito |
|---|---|
| `02_un_comtrade_pipeline.ipynb` | Extracción mediante API, controles de calidad, modelado y lógica incremental. |
| `03_trade_dashboard.ipynb` | Exportación analítica y preparación de datos para el dashboard. |
| `data/raw/comtrade/` | Archivos Parquet locales e inventario de disponibilidad. |
| `data/processed/comtrade.duckdb` | Base de datos analítica local. |
| [`dashboard_web/global_trade/`](dashboard_web/global_trade/) | Dashboard interactivo y archivos JSON preparados. |

### Reproducción local

Utilizar Python con `pandas`, `requests`, `python-dotenv`, `pyarrow`, `duckdb` y Jupyter. Configurar una clave propia `COMTRADE_API_KEY` en un archivo `.env` local (nunca publicar credenciales). Ejecutar en orden las etapas del pipeline y de exportación del dashboard si se necesitan regenerar los datos. Para visualizar el dashboard preparado, ejecutar `python -m http.server 8123 --directory dashboard_web/global_trade` desde la raíz del repositorio y abrir `http://localhost:8123/`.

## Limitaciones y mejoras futuras

Los datos miden comercio internacional declarado, no ventas minoristas, consumo ni rentabilidad. La cobertura varía entre años y las muestras elegibles no necesariamente representan al mundo entero. Los valores están en dólares corrientes, sin ajuste por inflación. Se utilizan cuatro versiones de la clasificación arancelaria cuya equivalencia completa de alcance no ha sido verificada de forma independiente. No se recuperó un mes inventariado de Granada y permanecen documentadas 14 diferencias de conciliación. Las partidas seleccionadas incluyen algunos productos más allá de los cosméticos.

**Versión 1.0:** datos disponibles hasta octubre de 2026. La detección incremental de cambios y la lógica de descarga selectiva están preparadas; la actualización automatizada de extremo a extremo queda como mejora futura.

## Sobre la autora

**Camila Leal Ledesma** — Ingeniera de Producción | Data Analyst | Business Intelligence y Analítica Comercial

[GitHub](https://github.com/camilalealle) · [Portafolio](https://camilalealle.github.io/)
