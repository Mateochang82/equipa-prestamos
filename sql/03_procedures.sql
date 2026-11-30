-- =====================================================================
-- 03_procedures.sql  ·  Procedimientos almacenados (2)
-- Códigos SQLSTATE propios que la API traduce a HTTP:
--   PR404 -> 404 (no existe)   PR409 -> 409 (conflicto)   PR422 -> 422 (regla)
-- Los procedimientos NO hacen COMMIT: se ejecutan dentro de la transacción
-- que abre quien los llama (la API o psql). El préstamo/devolución y su evento
-- (insertado por trigger) se confirman o se revierten juntos.
-- =====================================================================

-- P1. Prestar un equipo a un estudiante.
CREATE OR REPLACE PROCEDURE sp_prestar_equipo(
    p_id_estudiante INTEGER,
    p_id_equipo     INTEGER,
    p_dias          INTEGER DEFAULT NULL,      -- NULL = máximo de la categoría
    p_observacion   VARCHAR DEFAULT NULL,
    INOUT p_id_prestamo INTEGER DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
    v_activo  BOOLEAN;
    v_estado  VARCHAR;
    v_dias_max SMALLINT;
BEGIN
    SELECT activo INTO v_activo FROM estudiante WHERE id_estudiante = p_id_estudiante;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Estudiante % no existe', p_id_estudiante USING ERRCODE = 'PR404';
    END IF;
    IF NOT v_activo THEN
        RAISE EXCEPTION 'Estudiante % está inactivo', p_id_estudiante USING ERRCODE = 'PR422';
    END IF;

    -- Bloquea la fila del equipo para serializar solicitudes sobre el mismo equipo.
    SELECT e.estado, c.dias_max_prestamo INTO v_estado, v_dias_max
    FROM equipo e JOIN categoria c USING (id_categoria)
    WHERE e.id_equipo = p_id_equipo
    FOR UPDATE OF e;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Equipo % no existe', p_id_equipo USING ERRCODE = 'PR404';
    END IF;
    IF v_estado <> 'ACTIVO' THEN
        RAISE EXCEPTION 'Equipo % no está activo (estado %)', p_id_equipo, v_estado USING ERRCODE = 'PR422';
    END IF;
    IF NOT fn_equipo_disponible(p_id_equipo) THEN
        RAISE EXCEPTION 'Equipo % ya tiene un préstamo abierto', p_id_equipo USING ERRCODE = 'PR409';
    END IF;
    IF p_dias IS NOT NULL AND (p_dias < 1 OR p_dias > v_dias_max) THEN
        RAISE EXCEPTION 'Días solicitados (%) fuera del rango 1..% de la categoría', p_dias, v_dias_max
            USING ERRCODE = 'PR422';
    END IF;

    -- El índice ux_prestamo_equipo_abierto es la última barrera ante carreras.
    INSERT INTO prestamo (id_estudiante, id_equipo, fecha_prestamo, fecha_limite, observacion)
    VALUES (p_id_estudiante, p_id_equipo, now(),
            now() + make_interval(days => COALESCE(p_dias, v_dias_max)), p_observacion)
    RETURNING id_prestamo INTO p_id_prestamo;
    -- trg_prestamo_apertura inserta el evento APERTURA en esta misma transacción.
END;
$$;

-- P2. Registrar la devolución de un préstamo abierto.
CREATE OR REPLACE PROCEDURE sp_devolver_equipo(
    p_id_prestamo INTEGER,
    p_observacion VARCHAR DEFAULT NULL,
    INOUT p_dias_atraso INTEGER DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
    v_devolucion TIMESTAMPTZ;
BEGIN
    SELECT fecha_devolucion INTO v_devolucion
    FROM prestamo WHERE id_prestamo = p_id_prestamo
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Préstamo % no existe', p_id_prestamo USING ERRCODE = 'PR404';
    END IF;
    IF v_devolucion IS NOT NULL THEN
        RAISE EXCEPTION 'Préstamo % ya fue devuelto el %', p_id_prestamo, v_devolucion USING ERRCODE = 'PR409';
    END IF;

    UPDATE prestamo
       SET fecha_devolucion = now(),
           observacion = COALESCE(p_observacion, observacion)
     WHERE id_prestamo = p_id_prestamo;
    -- trg_prestamo_devolucion inserta el evento DEVOLUCION en esta misma transacción.

    p_dias_atraso := fn_dias_atraso(p_id_prestamo, CURRENT_DATE);
END;
$$;
