-- =====================================================================
-- 02_functions.sql  ·  Funciones de negocio (2)
-- =====================================================================

-- F1. ¿Puede prestarse hoy el equipo? Activo y sin préstamo abierto.
--     Devuelve NULL si el equipo no existe.
CREATE OR REPLACE FUNCTION fn_equipo_disponible(p_id_equipo INTEGER)
RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
    SELECT e.estado = 'ACTIVO'
           AND NOT EXISTS (SELECT 1 FROM prestamo p
                           WHERE p.id_equipo = e.id_equipo
                             AND p.fecha_devolucion IS NULL)
    FROM equipo e
    WHERE e.id_equipo = p_id_equipo;
$$;

-- F2. Días de atraso de un préstamo a una fecha de corte.
--     Si se devolvió antes o en la fecha de corte, cuenta hasta la devolución;
--     si sigue abierto (o se devolvió después del corte), cuenta hasta el corte.
--     Nunca es negativo. NULL si el préstamo no existe.
CREATE OR REPLACE FUNCTION fn_dias_atraso(p_id_prestamo INTEGER,
                                          p_fecha_corte DATE DEFAULT CURRENT_DATE)
RETURNS INTEGER
LANGUAGE sql STABLE AS $$
    SELECT GREATEST(0,
             (CASE WHEN p.fecha_devolucion IS NOT NULL
                        AND p.fecha_devolucion::date <= p_fecha_corte
                   THEN p.fecha_devolucion::date
                   ELSE p_fecha_corte END)
             - p.fecha_limite::date)
    FROM prestamo p
    WHERE p.id_prestamo = p_id_prestamo;
$$;
