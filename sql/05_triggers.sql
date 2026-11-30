-- =====================================================================
-- 05_triggers.sql  ·  Triggers (2) y sus funciones auxiliares
-- (las funciones auxiliares de trigger no cuentan como funciones de negocio)
-- =====================================================================

-- Nota de diseño: evento_prestamo es una BITÁCORA DE AUDITORÍA. Su columna
-- «detalle» guarda a propósito una instantánea legible del momento (plazo, días
-- de atraso). No es la fuente de verdad: los valores vigentes se calculan siempre
-- desde prestamo con fn_dias_atraso / fn_equipo_disponible.

-- T1. Auditoría de apertura: todo préstamo nuevo deja un evento APERTURA.
--     Si el préstamo se inserta ya cerrado (carga histórica), también deja la
--     DEVOLUCION, para que ninguna devolución quede sin registrar.
CREATE OR REPLACE FUNCTION trgfn_registrar_apertura()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO evento_prestamo (id_prestamo, tipo, fecha_evento, detalle)
    VALUES (NEW.id_prestamo, 'APERTURA', NEW.fecha_prestamo,
            format('Equipo %s prestado a estudiante %s; límite %s',
                   NEW.id_equipo, NEW.id_estudiante,
                   to_char(NEW.fecha_limite, 'YYYY-MM-DD HH24:MI')));
    IF NEW.fecha_devolucion IS NOT NULL THEN
        INSERT INTO evento_prestamo (id_prestamo, tipo, fecha_evento, detalle)
        VALUES (NEW.id_prestamo, 'DEVOLUCION', NEW.fecha_devolucion,
                format('Devuelto con %s día(s) de atraso (registrado al insertar)',
                       fn_dias_atraso(NEW.id_prestamo, NEW.fecha_devolucion::date)));
    END IF;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_prestamo_apertura
AFTER INSERT ON prestamo
FOR EACH ROW EXECUTE FUNCTION trgfn_registrar_apertura();

-- T2. Devolución una sola vez: al pasar fecha_devolucion de NULL a un valor se
--     registra el evento DEVOLUCION; cualquier cambio sobre una devolución ya
--     registrada (reabrir o alterar la fecha) se rechaza.
CREATE OR REPLACE FUNCTION trgfn_registrar_devolucion()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.fecha_devolucion IS NOT NULL THEN
        RAISE EXCEPTION 'La devolución del préstamo % ya fue registrada', OLD.id_prestamo
            USING ERRCODE = 'PR409';
    END IF;
    INSERT INTO evento_prestamo (id_prestamo, tipo, fecha_evento, detalle)
    VALUES (NEW.id_prestamo, 'DEVOLUCION', NEW.fecha_devolucion,
            format('Devuelto con %s día(s) de atraso',
                   fn_dias_atraso(NEW.id_prestamo, NEW.fecha_devolucion::date)));
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_prestamo_devolucion
AFTER UPDATE OF fecha_devolucion ON prestamo
FOR EACH ROW
WHEN (OLD.fecha_devolucion IS DISTINCT FROM NEW.fecha_devolucion)
EXECUTE FUNCTION trgfn_registrar_devolucion();
