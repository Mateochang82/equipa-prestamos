#!/usr/bin/env sh
# Demo en vivo por HTTP con curl (Linux, macOS o Git Bash). No necesita internet.
# Uso: sh scripts/demo.sh [http://localhost:8000]
set -eu
BASE="${1:-http://localhost:8000}"
S=$(date +%H%M%S)
num() { sed -n "s/.*\"$1\":\([0-9]*\).*/\1/p" | head -n1; }
# Niveles de seguridad: los cambios exigen sesión. La demo entra como admin (usuarios en sql/08_usuarios.sh).
TOKEN=$(curl -s -X POST -H 'Content-Type: application/json' "$BASE/sesion" \
     -d '{"nombre_usuario":"admin","clave":"Admin2026!"}' | sed -n 's/.*"token":"\([0-9a-f]*\)".*/\1/p')
AUTH="Authorization: Bearer $TOKEN"
req() { m=$1; p=$2; shift 2; printf '\n> %s %s\n' "$m" "$p"; curl -s -w '\n< HTTP %{http_code}\n' -X "$m" -H 'Content-Type: application/json' -H "$AUTH" "$@" "$BASE$p"; }

echo "=== 1. Salud";                req GET /health
echo "=== 2. Catalogo disponible";   req GET '/equipos?disponible=true'
echo "=== 3. Crear equipo DEMO-$S"
ID=$(curl -s -X POST -H 'Content-Type: application/json' -H "$AUTH" "$BASE/equipos" \
     -d "{\"codigo_inventario\":\"DEMO-$S\",\"id_categoria\":3,\"marca\":\"Nikon\",\"modelo\":\"Z30\"}" | num id_equipo)
req GET "/equipos/$ID"
echo "=== 4. Prestar equipo $ID"
PR=$(curl -s -X POST -H 'Content-Type: application/json' -H "$AUTH" "$BASE/prestamos" \
     -d "{\"id_estudiante\":1,\"id_equipo\":$ID,\"dias\":2}" | num id_prestamo)
req GET "/prestamos/$PR"
echo "=== 5. Duplicado (409)";      req POST /prestamos -d "{\"id_estudiante\":2,\"id_equipo\":$ID}"
echo "=== 6. Prestamos activos";    req GET /prestamos/activos
echo "=== 7. Devolver";             req POST "/prestamos/$PR/devolucion" -d '{"observacion":"Demo"}'
echo "=== 8. Eventos (triggers)";   req GET "/prestamos/$PR/eventos"
echo "=== 9. Borrar con historial (409)"; req DELETE "/equipos/$ID"
