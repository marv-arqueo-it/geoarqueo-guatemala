# ETL-15F — Fichas documentales autorizadas

Esta fase añade información pública aprobada al geoportal sin cambiar las fichas históricas de Guatemala ni el JSON territorial. `data/documentacion-autorizada.json` se inicia como una lista vacía; no contiene datos sintéticos ni privados.

## Contrato y seguridad

- Cada entrada tiene exactamente `id`, `campos`, `caracteristicas` y `referencia`.
- Su identificador debe existir en `data/sitios-autorizados.json`; no se empareja por nombre ni municipio.
- Se muestran solo los nueve campos textuales admitidos y los cinco tipos arqueológicos, con estados autorizados. No se publican evidencias, imágenes, coordenadas, rutas privadas, autores de aportes ni metadatos de la revisión.
- La temporalidad aprobada de fichas nuevas se incorpora al filtro y estadísticas. Los estados positivos autorizados alimentan los conteos; los estados no identificados, sin información o destrucción reportada se distinguen en la ficha y no se interpretan como inexistencia. El legado histórico conserva su información y su matriz; si recibe documentación nueva, se presenta como complemento.
- Cualquier archivo documental inválido, ausente o desincronizado deja el catálogo territorial disponible y oculta la documentación adicional. El contenido se inserta como texto, no como HTML. La comprobación de patrones sensibles es auxiliar: no reemplaza la revisión de privacidad, derechos y atribución.
- Un documento revocado en Supabase se retira de la siguiente exportación completa. No se revoca automáticamente lo publicado en GitHub: hay que reemplazar ambos JSON que correspondan y volver a desplegar. Git conserva el historial; nunca publicar información sensible, ni siquiera en una rama de prueba.

## Laboratorio

En un clon local del geoportal:

```powershell
node --check .\js\app.js
node .\tests\publicaciones.cjs
node .\tests\documentacion.cjs
python .\tests\smoke.py
```

La simulación sintética se ejecuta en memoria, no escribe en los catálogos. El resultado esperado contiene `PASS: ETL-15F`.

## Piloto de producción

1. Instalar 018 y desplegar GeoArqueo Gestor tras las pruebas ETL-15E.
2. Seleccionar una ficha de Sacatepéquez con aportes revisados y autorización territorial vigente. Autorizar únicamente resúmenes contrastados, con referencia bibliográfica y confirmación de privacidad y derechos. No inventar textos para la prueba.
3. Descargar el JSON documental completo desde Publicaciones. Verificar en Supabase el número de autorizaciones documentales:
   ```sql
   SELECT count(*) AS documentos_autorizados FROM public.publicaciones_documentales;
   ```
4. En el clon del geoportal, validar primero sin escribir, usando el total obtenido en la consulta (el ejemplo supone una autorización). 
   ```powershell
   $archivo = "$env:USERPROFILE\Downloads\documentacion-autorizada.json"
   node .\scripts\importar_documentacion.cjs "$archivo" 1
   node .\scripts\importar_documentacion.cjs "$archivo" 1 --aplicar
   git diff -- data/documentacion-autorizada.json
   node .\tests\documentacion.cjs
   ```
5. Para ver el resultado antes de publicar: `python -m http.server 8000 --bind 127.0.0.1`, abrir http://127.0.0.1:8000. Comprobar ficha enriquecida, ficha sin autorización y ficha histórica (p. ej. Aycinena).
6. Solo si el contenido público y las pruebas son correctos, confirmar el archivo específico en Git y publicar mediante el procedimiento habitual del geoportal. Para revocar, repetir la descarga completa y la importación con el total actualizado (puede ser cero).

En incorporaciones departamentales posteriores, generar exportaciones territoriales y documentales del mismo estado del Gestor, aplicar localmente la territorial y después la documental, ejecutar ambas pruebas, revisar ambos diff y hacer un único commit/despliegue. Una reautorización territorial invalida la documental en el Gestor incluso con el mismo id; por eso siempre regenerar ambas copias cuando se cambien autorizaciones territoriales. No subir el paquete privado de ETL ni el archivo de origen por error.
