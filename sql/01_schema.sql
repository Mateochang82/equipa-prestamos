-- =====================================================================
-- 01_schema.sql  ·  Sistema de préstamos de equipos universitarios
-- Seis tablas en 3FN: programa, estudiante, categoria, equipo,
-- prestamo y evento_prestamo.
-- =====================================================================
SET client_min_messages = warning;
SET TIME ZONE 'America/Bogota';

-- Programa académico al que pertenece cada estudiante.
CREATE TABLE programa (
    id_programa   SERIAL       PRIMARY KEY,
    codigo        VARCHAR(10)  NOT NULL UNIQUE,          -- clave alternativa
    nombre        VARCHAR(120) NOT NULL UNIQUE,          -- clave alternativa
    facultad      VARCHAR(120) NOT NULL
);

-- Estudiante habilitado para solicitar préstamos.
CREATE TABLE estudiante (
    id_estudiante SERIAL       PRIMARY KEY,
    codigo        VARCHAR(12)  NOT NULL UNIQUE,          -- código institucional (alternativa)
    documento     VARCHAR(20)  NOT NULL UNIQUE,          -- documento de identidad (alternativa)
    nombres       VARCHAR(80)  NOT NULL,
    apellidos     VARCHAR(80)  NOT NULL,
    correo        VARCHAR(120) NOT NULL UNIQUE
                  CHECK (correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    id_programa   INTEGER      NOT NULL
                  REFERENCES programa(id_programa) ON UPDATE CASCADE ON DELETE RESTRICT,
    activo        BOOLEAN      NOT NULL DEFAULT TRUE
);

-- Categoría de equipo: define la política de días máximos de préstamo.
CREATE TABLE categoria (
    id_categoria      SERIAL       PRIMARY KEY,
    nombre            VARCHAR(60)  NOT NULL UNIQUE,      -- clave alternativa
    descripcion       VARCHAR(255),
    dias_max_prestamo SMALLINT     NOT NULL CHECK (dias_max_prestamo BETWEEN 1 AND 60)
);

-- Equipo físico inventariado. La disponibilidad NO se almacena: se deriva
-- de la existencia de un préstamo abierto (fn_equipo_disponible).
CREATE TABLE equipo (
    id_equipo         SERIAL       PRIMARY KEY,
    codigo_inventario VARCHAR(20)  NOT NULL UNIQUE,      -- código de inventario único
    numero_serie      VARCHAR(60)  UNIQUE,               -- puede faltar en equipos antiguos
    id_categoria      INTEGER      NOT NULL
                      REFERENCES categoria(id_categoria) ON UPDATE CASCADE ON DELETE RESTRICT,
    marca             VARCHAR(60)  NOT NULL,
    modelo            VARCHAR(80)  NOT NULL,
    estado            VARCHAR(15)  NOT NULL DEFAULT 'ACTIVO'
                      CHECK (estado IN ('ACTIVO', 'MANTENIMIENTO', 'BAJA')),
    fecha_adquisicion DATE         NOT NULL DEFAULT CURRENT_DATE
);

-- Préstamo: un estudiante retira UN equipo físico.
CREATE TABLE prestamo (
    id_prestamo      SERIAL       PRIMARY KEY,
    id_estudiante    INTEGER      NOT NULL
                     REFERENCES estudiante(id_estudiante) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_equipo        INTEGER      NOT NULL
                     REFERENCES equipo(id_equipo) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_prestamo   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    fecha_limite     TIMESTAMPTZ  NOT NULL,
    fecha_devolucion TIMESTAMPTZ,                         -- NULL = préstamo abierto
    observacion      VARCHAR(255),
    CONSTRAINT ck_prestamo_limite     CHECK (fecha_limite > fecha_prestamo),
    CONSTRAINT ck_prestamo_devolucion CHECK (fecha_devolucion IS NULL OR fecha_devolucion >= fecha_prestamo)
);

-- Regla de concurrencia: como máximo UN préstamo abierto por equipo.
-- El índice único parcial la garantiza aunque lleguen dos solicitudes simultáneas.
CREATE UNIQUE INDEX ux_prestamo_equipo_abierto
    ON prestamo (id_equipo) WHERE fecha_devolucion IS NULL;
CREATE INDEX ix_prestamo_estudiante ON prestamo (id_estudiante);

-- Bitácora de eventos de cada préstamo (alimentada por triggers).
CREATE TABLE evento_prestamo (
    id_evento    SERIAL       PRIMARY KEY,
    id_prestamo  INTEGER      NOT NULL
                 REFERENCES prestamo(id_prestamo) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo         VARCHAR(12)  NOT NULL CHECK (tipo IN ('APERTURA', 'DEVOLUCION')),
    fecha_evento TIMESTAMPTZ  NOT NULL DEFAULT now(),
    detalle      VARCHAR(255),
    usuario_bd   VARCHAR(63)  NOT NULL DEFAULT session_user,  -- rol que inició la sesión
    CONSTRAINT uq_evento_unico_por_tipo UNIQUE (id_prestamo, tipo)   -- cada evento ocurre una sola vez
);
