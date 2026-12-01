#!/bin/sh
# 09_seguridad.sh · Niveles de seguridad y sesiones (después de 08_usuarios.sh).
#   Nivel 0 · sin sesión  : solo consultar (lecturas GET).
#   Nivel 1 · PRESTADOR   : además, registrar préstamos y devoluciones.
#   Nivel 2 · ADMIN       : además, crear/editar/eliminar equipos y administrar usuarios.
# Al iniciar sesión la base entrega un token aleatorio y guarda solo su hash SHA-256 con
# vencimiento de 8 horas. Cada escritura de la API llama a fn_usuario_de_sesion(token, nivel),
# que responde PR401 (sin sesión válida) o PR403 (nivel insuficiente).
# En una base que ya existe se aplica con:
#   docker compose exec db sh /docker-entrypoint-initdb.d/09_seguridad.sh
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
     -v api_user="${API_DB_USER:-prestamos_api}" <<'SQL'
CREATE TABLE IF NOT EXISTS rol (
    codigo      VARCHAR(12)  PRIMARY KEY,
    nivel       SMALLINT     NOT NULL UNIQUE CHECK (nivel BETWEEN 1 AND 9),
    descripcion VARCHAR(255) NOT NULL
);
INSERT INTO rol (codigo, nivel, descripcion) VALUES
 ('PRESTADOR', 1, 'Consulta todo y registra préstamos y devoluciones'),
 ('ADMIN',     2, 'Todo lo del prestador, más inventario de equipos y usuarios')
ON CONFLICT (codigo) DO NOTHING;

-- El rol del usuario pasa de una lista fija (CHECK) a la tabla rol (clave foránea).
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS usuario_rol_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_rol_fkey') THEN
    ALTER TABLE usuario ADD CONSTRAINT usuario_rol_fkey
      FOREIGN KEY (rol) REFERENCES rol (codigo) ON UPDATE CASCADE ON DELETE RESTRICT;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS sesion (
    token_hash  TEXT         PRIMARY KEY,                 -- SHA-256 del token; el token no se guarda
    id_usuario  INTEGER      NOT NULL REFERENCES usuario (id_usuario) ON DELETE CASCADE,
    creada_en   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    expira_en   TIMESTAMPTZ  NOT NULL
);

CREATE OR REPLACE FUNCTION fn_iniciar_sesion(p_usuario VARCHAR, p_clave TEXT)
RETURNS TABLE (token TEXT, id_usuario INTEGER, nombre_usuario VARCHAR, nombre_completo VARCHAR,
               rol VARCHAR, nivel SMALLINT, expira_en TIMESTAMPTZ)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    u RECORD;
    t TEXT;
BEGIN
    SELECT * INTO u FROM fn_autenticar(p_usuario, p_clave);
    IF u.id_usuario IS NULL THEN
        RAISE EXCEPTION 'Usuario o clave incorrectos, o el usuario está inactivo.' USING ERRCODE = 'PR401';
    END IF;
    DELETE FROM sesion WHERE sesion.expira_en < now();          -- limpieza de sesiones vencidas
    t := encode(seguridad.gen_random_bytes(32), 'hex');
    INSERT INTO sesion (token_hash, id_usuario, expira_en)
    VALUES (encode(seguridad.digest(t, 'sha256'), 'hex'), u.id_usuario, now() + interval '8 hours');
    RETURN QUERY
    SELECT t, us.id_usuario, us.nombre_usuario, us.nombre_completo, us.rol, r.nivel, now() + interval '8 hours'
    FROM usuario us JOIN rol r ON r.codigo = us.rol WHERE us.id_usuario = u.id_usuario;
END $$;

CREATE OR REPLACE FUNCTION fn_usuario_de_sesion(p_token TEXT, p_nivel_minimo SMALLINT)
RETURNS TABLE (id_usuario INTEGER, nombre_usuario VARCHAR, rol VARCHAR, nivel SMALLINT)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE
    v RECORD;
BEGIN
    SELECT us.id_usuario, us.nombre_usuario, us.rol, r.nivel INTO v
    FROM sesion s JOIN usuario us ON us.id_usuario = s.id_usuario JOIN rol r ON r.codigo = us.rol
    WHERE s.token_hash = encode(seguridad.digest(coalesce(p_token, ''), 'sha256'), 'hex')
      AND s.expira_en > now() AND us.activo;
    IF v.id_usuario IS NULL THEN
        RAISE EXCEPTION 'Inicia sesión para hacer cambios (la sesión no existe o venció).' USING ERRCODE = 'PR401';
    END IF;
    IF v.nivel < p_nivel_minimo THEN
        RAISE EXCEPTION 'El rol % (nivel %) no puede hacer esta acción: requiere nivel %.', v.rol, v.nivel, p_nivel_minimo
              USING ERRCODE = 'PR403';
    END IF;
    RETURN QUERY SELECT v.id_usuario, v.nombre_usuario, v.rol, v.nivel;
END $$;

CREATE OR REPLACE FUNCTION fn_cerrar_sesion(p_token TEXT)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    DELETE FROM sesion WHERE token_hash = encode(seguridad.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

-- La API no lee la tabla sesion: solo usa las tres funciones.
REVOKE ALL ON sesion FROM :"api_user";
GRANT SELECT ON rol TO :"api_user";
GRANT EXECUTE ON FUNCTION fn_iniciar_sesion(VARCHAR, TEXT), fn_usuario_de_sesion(TEXT, SMALLINT),
                          fn_cerrar_sesion(TEXT) TO :"api_user";
SQL
