# GeoArqueo Guatemala

Geoportal experimental del patrimonio arqueológico de Guatemala, iniciativa de Arqueología Guatemalteca.

## Estado
Prototipo **v0.1**, diseñado con la misma filosofía modular de GeoPaleo Guatemala, pero con identidad y datos independientes.

- Portada y navegación adaptable a móviles.
- Mapa Leaflet con tres **referencias territoriales demostrativas**, **no** sitios arqueológicos.
- Filtros, resultados y ventana emergente de ficha.
- Estructura preparada para incorporar un inventario documental posteriormente.

## Ejecutar
Por las peticiones `fetch`, usar un servidor local (no abrir con `file://`). Por ejemplo: `python -m http.server 8000` y luego `http://localhost:8000`.

## Publicar con GitHub Pages
En Settings → Pages seleccionar Deploy from a branch → `main` → `/(root)` una vez aprobado el pull request. La publicación requiere configurar Pages; crear o fusionar un PR no la habilita automáticamente.

## Datos y seguridad patrimonial
**No subir PDF originales, fichas sensibles ni coordenadas exactas de sitios arqueológicos no autorizados al repositorio público, ni siquiera a ramas de desarrollo.** Los archivos `data/referencias-demo.json` solo contienen puntos de referencia urbana general en Guatemala, Flores y Puerto Barrios. Nunca deben presentarse como sitios arqueológicos reales.

La importación de un inventario futuro de aproximadamente 6,000 registros requerirá revisión de derechos, fuentes, precisión espacial y riesgos de saqueo antes de publicar. Los archivos fuente y la base de trabajo privada deben mantenerse fuera de GitHub Pages.

## Estructura
- `index.html`: portada y secciones.
- `css/styles.css`: identidad visual y responsive.
- `js/app.js`: mapa, búsqueda, catálogo y fichas.
- `data/referencias-demo.json`: referencias genéricas exclusivamente demostrativas.
- `docs/PLAN.md`: hitos siguientes.
- `tests/smoke.py`: pruebas estáticas mínimas.

Las imágenes remotas y el mapa requieren conexión a Internet; la fotografía de portada es **ilustrativa**, pendiente de reemplazar por material propio o con licencia comprobada.

## v0.2
Fotografías propias proporcionadas por el autor del proyecto (2019), portada y galería local. Corrección de carga CSS y contención Leaflet. Ver docs/H1-02.md.
