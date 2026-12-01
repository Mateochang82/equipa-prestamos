#!/bin/sh
# 08_usuarios.sh · Usuarios del sistema (quién opera la consola) con rol y clave cifrada.
# Se ejecuta en el primer arranque de db, después de 07_roles.sh (necesita el rol de la API).
#   - usuario: ADMIN (administra usuarios e inventario) o PRESTADOR (registra préstamos).
#   - la clave se guarda solo como hash bcrypt (pgcrypto); nadie la puede leer en claro.
#   - prestamo.id_usuario registra qué usuario prestó cada equipo.
#   - la API puede leer los usuarios pero NO la columna clave_hash; para iniciar sesión
#     llama a fn_autenticar (SECURITY DEFINER), que compara el hash dentro de la base.
# En una base que ya existe se aplica con:
#   docker compose exec db sh /docker-entrypoint-initdb.d/08_usuarios.sh
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v api_user="${API_DB_USER:-prestamos_api}" <<'SQL'
-- pgcrypto (bcrypt) en su propio esquema para no mezclar sus funciones con las del negocio.
CREATE SCHEMA IF NOT EXISTS seguridad;
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA seguridad;
DO $$ BEGIN
  IF (SELECT extnamespace <> 'seguridad'::regnamespace FROM pg_extension WHERE extname = 'pgcrypto') THEN
    ALTER EXTENSION pgcrypto SET SCHEMA seguridad;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS usuario (
    id_usuario      SERIAL       PRIMARY KEY,
    nombre_usuario  VARCHAR(30)  NOT NULL UNIQUE
                    CHECK (nombre_usuario ~ '^[a-z0-9._-]{3,30}$'),   -- minúsculas, sin espacios
    nombre_completo VARCHAR(120) NOT NULL,
    rol             VARCHAR(12)  NOT NULL DEFAULT 'PRESTADOR'
                    CHECK (rol IN ('ADMIN', 'PRESTADOR')),
    clave_hash      TEXT         NOT NULL,                             -- bcrypt, nunca texto plano
    activo          BOOLEAN      NOT NULL DEFAULT TRUE,
    creado_en       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    ultimo_acceso   TIMESTAMPTZ
);

-- Quién registró cada préstamo (nulo en préstamos anteriores a los usuarios).
ALTER TABLE prestamo ADD COLUMN IF NOT EXISTS id_usuario INTEGER
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT;

-- Inicio de sesión: devuelve el usuario si la clave coincide y está activo; si no, nada.
CREATE OR REPLACE FUNCTION fn_autenticar(p_usuario VARCHAR, p_clave TEXT)
RETURNS TABLE (id_usuario INTEGER, nombre_usuario VARCHAR, nombre_completo VARCHAR, rol VARCHAR)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
    RETURN QUERY
    UPDATE usuario u SET ultimo_acceso = now()
     WHERE u.nombre_usuario = lower(p_usuario)
       AND u.activo
       AND u.clave_hash = seguridad.crypt(p_clave, u.clave_hash)
    RETURNING u.id_usuario, u.nombre_usuario, u.nombre_completo, u.rol;
END $$;

-- Usuarios iniciales de demostración (claves de prueba; cámbienlas fuera de la demo).
INSERT INTO usuario (nombre_usuario, nombre_completo, rol, clave_hash) VALUES
 ('admin',      'Administrador del sistema', 'ADMIN',     seguridad.crypt('Admin2026!',  seguridad.gen_salt('bf'))),
 ('prestador1', 'Prestador 1',               'PRESTADOR', seguridad.crypt('Prestador1!', seguridad.gen_salt('bf'))),
 ('prestador2', 'Prestador 2',               'PRESTADOR', seguridad.crypt('Prestador2!', seguridad.gen_salt('bf')))
ON CONFLICT (nombre_usuario) DO NOTHING;

-- Permisos de la API: leer usuarios sin la clave, crearlos y activarlos/desactivarlos.
GRANT SELECT (id_usuario, nombre_usuario, nombre_completo, rol, activo, creado_en, ultimo_acceso)
      ON usuario TO :"api_user";
GRANT INSERT ON usuario TO :"api_user";
GRANT UPDATE (nombre_completo, rol, activo) ON usuario TO :"api_user";
GRANT USAGE ON SEQUENCE usuario_id_usuario_seq TO :"api_user";
GRANT EXECUTE ON FUNCTION fn_autenticar(VARCHAR, TEXT) TO :"api_user";
GRANT USAGE ON SCHEMA seguridad TO :"api_user";
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA seguridad TO :"api_user";
SQL
