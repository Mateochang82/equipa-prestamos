-- =====================================================================
-- 06_seed.sql  ·  Datos de DEMOSTRACIÓN (ficticios)
-- Las fechas son relativas a la fecha de carga para que los casos
-- (equipo libre, préstamo abierto vencido, préstamo cerrado) existan siempre.
-- Las pruebas automáticas crean sus propios datos con prefijo TEST-.
-- =====================================================================
SET TIME ZONE 'America/Bogota';

INSERT INTO programa (codigo, nombre, facultad) VALUES
 ('IST', 'Ingeniería de Sistemas y Computación', 'Ingeniería'),
 ('IND', 'Ingeniería Industrial',                 'Ingeniería'),
 ('MED', 'Medicina',                              'Ciencias de la Salud'),
 ('DIS', 'Diseño Gráfico',                        'Arquitectura y Diseño'),
 ('ADM', 'Administración de Empresas',            'Escuela de Negocios');

INSERT INTO estudiante (codigo, documento, nombres, apellidos, correo, id_programa, activo) VALUES
 ('200180001', '1001000001', 'Laura',   'Gómez Pérez',     'lgomez@demo.edu.co',    1, TRUE),
 ('200180002', '1001000002', 'Andrés',  'Martínez Ruiz',   'amartinez@demo.edu.co', 1, TRUE),
 ('200180003', '1001000003', 'Camila',  'Herrera Díaz',    'cherrera@demo.edu.co',  2, TRUE),
 ('200180004', '1001000004', 'Santiago','López Torres',    'slopez@demo.edu.co',    3, TRUE),
 ('200180005', '1001000005', 'Valentina','Castro Mejía',   'vcastro@demo.edu.co',   4, TRUE),
 ('200180006', '1001000006', 'Mateo',   'Rojas Vargas',    'mrojas@demo.edu.co',    5, TRUE),
 ('200180007', '1001000007', 'Daniela', 'Suárez Pineda',   'dsuarez@demo.edu.co',   2, TRUE),
 ('200180008', '1001000008', 'Julián',  'Ortiz Cárdenas',  'jortiz@demo.edu.co',    3, FALSE);  -- inactivo

INSERT INTO categoria (nombre, descripcion, dias_max_prestamo) VALUES
 ('Portátil',   'Computadores portátiles para trabajo académico', 7),
 ('Tableta',    'Tabletas digitalizadoras y de lectura',          5),
 ('Cámara',     'Cámaras fotográficas y de video',                3),
 ('Proyector',  'Videoproyectores portátiles',                    2),
 ('Kit IoT',    'Kits de electrónica y microcontroladores',       14);

INSERT INTO equipo (codigo_inventario, numero_serie, id_categoria, marca, modelo, estado, fecha_adquisicion) VALUES
 ('INV-POR-001', 'SN-LEN-88231', 1, 'Lenovo',   'ThinkPad E14',      'ACTIVO',        '2024-02-10'),
 ('INV-POR-002', 'SN-DEL-55102', 1, 'Dell',     'Latitude 3440',     'ACTIVO',        '2024-02-10'),
 ('INV-POR-003', 'SN-HP-77310',  1, 'HP',       'ProBook 440',       'ACTIVO',        '2023-08-01'),
 ('INV-TAB-001', 'SN-SAM-10021', 2, 'Samsung',  'Galaxy Tab S9',     'ACTIVO',        '2025-01-15'),
 ('INV-TAB-002', 'SN-WAC-30012', 2, 'Wacom',    'One M',             'MANTENIMIENTO', '2022-05-20'),
 ('INV-CAM-001', 'SN-CAN-40001', 3, 'Canon',    'EOS R50',           'ACTIVO',        '2024-09-03'),
 ('INV-CAM-002', NULL,           3, 'Sony',     'ZV-E10',            'ACTIVO',        '2021-03-11'),
 ('INV-PRO-001', 'SN-EPS-60010', 4, 'Epson',    'EX3280',            'ACTIVO',        '2023-01-30'),
 ('INV-IOT-001', 'SN-ARD-90001', 5, 'Arduino',  'Starter Kit R4',    'ACTIVO',        '2025-03-01'),
 ('INV-IOT-002', 'SN-RPI-90002', 5, 'Raspberry','Pi 5 Kit',          'BAJA',          '2020-06-01');

-- Préstamos históricos. Se insertan abiertos (el trigger registra APERTURA)
-- y luego se cierran con UPDATE (el trigger registra DEVOLUCION).
INSERT INTO prestamo (id_estudiante, id_equipo, fecha_prestamo, fecha_limite, observacion) VALUES
 (1, 1, now() - interval '30 days', now() - interval '23 days', 'Cerrado a tiempo'),        -- id 1
 (3, 6, now() - interval '20 days', now() - interval '17 days', 'Cerrado con atraso'),      -- id 2
 (2, 3, now() - interval '12 days', now() - interval '5 days',  'Abierto y vencido'),       -- id 3
 (4, 4, now() - interval '2 days',  now() + interval '3 days',  'Abierto al día'),          -- id 4
 (5, 8, now() - interval '6 days',  now() - interval '4 days',  'Abierto y vencido'),       -- id 5
 (6, 9, now() - interval '10 days', now() + interval '4 days',  'Cerrado anticipadamente'); -- id 6

UPDATE prestamo SET fecha_devolucion = fecha_prestamo + interval '5 days' WHERE id_prestamo = 1;
UPDATE prestamo SET fecha_devolucion = fecha_limite   + interval '2 days' WHERE id_prestamo = 2;
UPDATE prestamo SET fecha_devolucion = fecha_prestamo + interval '3 days' WHERE id_prestamo = 6;
