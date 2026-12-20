# ETL-15 — Recepción del catálogo público

La fuente es el archivo completo sitios-autorizados.json descargado desde
Publicaciones en GeoArqueo Gestor (administrador). Nunca copiar el inventario,
paquete ETL, PDF ni fotografías privadas al repositorio público.

Antes de aplicar, confirmar los conteos de publicaciones autorizadas en
Supabase y verificar el contenido de la descarga. Ejemplo de Sacatepéquez
si se autorizaron expresamente 64 municipales y 11 departamentales y existe
una autorización anterior:

```powershell
$archivo = "$env:USERPROFILE\Downloads\sitios-autorizados.json"
node .\scripts\importar_publicaciones.cjs "$archivo" "Sacatepéquez" 64 11 76
node .\scripts\importar_publicaciones.cjs "$archivo" "Sacatepéquez" 64 11 76 --aplicar
node .\tests\publicaciones.cjs
git diff --stat
```

Ajustar las cantidades a la consulta real de autorizaciones; si los 11 casos
siguen privados, los valores serán distintos. El validador comprueba seis claves,
nulos de geometría, identificadores únicos, coincidencia de nombres territoriales
con la cartografía y ausencia de colisión de identidad con el catálogo histórico.
No verifica la procedencia criptográfica de la descarga: la selección y descarga
debe realizarla el administrador autorizado.

Se reemplaza el archivo completo (no se acumula sobre el anterior), así las
revocaciones salen de la siguiente versión. Una autorización superpuesta al
catálogo histórico no duplica ni sustituye la ficha original. Revisar el diff,
añadir únicamente data/sitios-autorizados.json y fusionar mediante PR.
Las referencias cartográficas son centros de límites administrativos, no sitios.
Las características, periodos y fotografías no forman parte de estas copias.
