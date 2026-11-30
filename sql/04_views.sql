-- =====================================================================
-- 04_views.sql  ·  Vistas (2, ambas multitabla)
-- =====================================================================

-- V1. Catálogo de equipos con su categoría y disponibilidad derivada.
CREATE OR REPLACE VIEW vw_catalogo_equipos AS
SELECT e.id_equipo,
       e.codigo_inventario,
       e.numero_serie,
       e.marca,
       e.modelo,
       e.estado,
       e.fecha_adquisicion,
       c.id_categoria,
       c.nombre            AS categoria,
       c.dias_max_prestamo,
       fn_equipo_disponible(e.id_equipo) AS disponible
FROM equipo e
JOIN categoria c ON c.id_categoria = e.id_categoria;

-- V2. Préstamos abiertos con estudiante, programa y equipo, y su mora al día de hoy.
CREATE OR REPLACE VIEW vw_prestamos_activos AS
SELECT p.id_prestamo,
       p.fecha_prestamo,
       p.fecha_limite,
       s.id_estudiante,
       s.codigo                          AS codigo_estudiante,
       s.nombres || ' ' || s.apellidos   AS estudiante,
       pr.nombre                         AS programa,
       e.id_equipo,
       e.codigo_inventario,
       c.nombre                          AS categoria,
       e.marca || ' ' || e.modelo        AS equipo,
       fn_dias_atraso(p.id_prestamo, CURRENT_DATE) AS dias_atraso,
       -- Mora en días calendario: vencido solo si hay al menos un día de atraso.
       (fn_dias_atraso(p.id_prestamo, CURRENT_DATE) > 0) AS vencido
FROM prestamo p
JOIN estudiante s ON s.id_estudiante = p.id_estudiante
JOIN programa  pr ON pr.id_programa  = s.id_programa
JOIN equipo     e ON e.id_equipo     = p.id_equipo
JOIN categoria  c ON c.id_categoria  = e.id_categoria
WHERE p.fecha_devolucion IS NULL;
