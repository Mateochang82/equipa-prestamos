#!/bin/sh
# 07_roles.sh · Rol de la API con mínimo privilegio (se ejecuta en el primer arranque de db).
# POSTGRES_USER es el dueño del esquema (superusuario de la imagen); la API NO lo usa.
# La API se conecta como API_DB_USER, que:
#   - no es superusuario ni dueño de las tablas;
#   - puede leer y escribir el inventario y los préstamos;
#   - en evento_prestamo solo puede SELECT (los triggers insertan como dueño por
#     SECURITY DEFINER), así que no puede alterar ni borrar la auditoría.
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v api_user="${API_DB_USER:-prestamos_api}" -v api_pass="${API_DB_PASSWORD:-api_demo_cambiar}" <<'SQL'
CREATE ROLE :"api_user" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'api_pass';
GRANT CONNECT ON DATABASE :"DBNAME" TO :"api_user";
GRANT USAGE ON SCHEMA public TO :"api_user";
GRANT SELECT ON ALL TABLES IN SCHEMA public TO :"api_user";
GRANT INSERT, UPDATE, DELETE ON equipo TO :"api_user";
GRANT INSERT, UPDATE ON prestamo TO :"api_user";
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO :"api_user";
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO :"api_user";
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO :"api_user";
-- Las funciones de trigger escriben la bitácora con los privilegios de su dueño.
ALTER FUNCTION trgfn_registrar_apertura() SECURITY DEFINER SET search_path = public;
ALTER FUNCTION trgfn_registrar_devolucion() SECURITY DEFINER SET search_path = public;
SQL
