# Beauty Market Intelligence — Global Trade Analytics

## Objetivo

Analizar la evolución del comercio internacional de productos
cosméticos y de cuidado personal entre enero de 2020 y octubre de 2026.

## Archivos vigentes

- metadata.json: información general del proyecto.
- historical_trend.json: evolución comparable de 52 reportantes.
- comparable_annual.json: crecimiento interanual comparable.
- category_growth.json: crecimiento por categoría.
- country_rankings.json: principales importadores y exportadores.
- country_growth.json: crecimiento comercial por país.
- top_relationships.json: principales relaciones comerciales (2026: enero-agosto).
- coverage_annual.json: cobertura histórica.
- global_overview.json: datos mensuales en formato columns/data. El dashboard lo carga
  solo para el ranking de enero-agosto de 2026.
- partner_catalog.json: catálogo geográfico.
- trade_partners/: registros bilaterales mensuales por reportante, categoría y flujo.
  El dashboard los carga solo al consultar la composición del comercio bilateral.

## Preguntas principales

1. ¿Cómo ha evolucionado el comercio mundial de la belleza?
2. ¿Quiénes son los principales importadores y exportadores?
3. ¿Qué países están ganando protagonismo?
4. ¿Cuáles son las principales relaciones comerciales?
5. ¿Qué categorías presentan mayor dinamismo comercial?
6. ¿Qué categorías de productos predominan en la relación comercial entre dos países?

## Reglas metodológicas

- Fuente: UN Comtrade, Naciones Unidas.
- Valores monetarios en dólares corrientes.
- No confundir comercio internacional con ventas minoristas.
- No sumar importaciones y exportaciones como tamaño único del mercado.
- Excluir Unión Europea y ASEAN de los totales mundiales.
- Mostrar la tendencia 2020-2025 con la muestra fija de 52 reportantes.
- Presentar 2026 por separado, mediante comparaciones equivalentes.
- En Países y Flujos comerciales, 2026 se presenta como enero-agosto (periodo parcial):
  solo países y rutas con datos en cada uno de esos ocho meses; no se compara con años completos.
- No interpretar menor cobertura como una caída comercial.
- No sustituir datos faltantes por ceros.
- Composición bilateral: importaciones según el destino y exportaciones según el origen,
  sin sumarlas; solo años con los doce meses declarados en la relación; los porcentajes
  corresponden únicamente al valor declarado disponible.
- Mostrar rankings anuales de reportantes con doce meses disponibles.
- Los grupos comparables pueden variar entre años.
- La equivalencia entre versiones HS está pendiente de verificación.
- Existen 14 diferencias de conciliación correspondientes a Paraguay.
- Granada no presenta registros de las categorías estudiadas en enero de 2023.
- Los archivos antiguos no incluidos en esta documentación
  no deben utilizarse en el dashboard actualizado.

## Presentación

Priorizar claridad, sencillez y Data Storytelling.
Utilizar pocos gráficos y destacar hallazgos respaldados por cifras.
Mantener la presentación bilingüe en español e inglés.