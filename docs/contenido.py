"""Contenido compartido por el informe PDF y la presentación (una sola fuente de verdad)."""

TITULO = "Préstamos de equipos universitarios"
SUBTITULO = "Proyecto final · Bases de Datos (curso 2424) · Universidad del Norte"
FECHA = "1 de diciembre de 2026"
INTEGRANTES = "Equipo de seis integrantes (nombres por completar por el equipo)"

PROBLEMA = (
    "Las dependencias de la universidad prestan portátiles, tabletas, cámaras, proyectores y kits de "
    "electrónica a sus estudiantes. Si el control se lleva en hojas de cálculo, un mismo equipo puede "
    "quedar asignado dos veces, no se sabe qué está disponible y la mora se calcula a mano. "
    "Este sistema guarda el inventario y los préstamos en PostgreSQL. La base de datos aplica las "
    "reglas y la API REST las expone a cualquier cliente.")

ALCANCE = [
    "Cada préstamo corresponde a un estudiante activo y a un único equipo físico identificado por su código de inventario.",
    "La disponibilidad no se guarda: se deriva de si existe un préstamo abierto y de que el equipo esté ACTIVO.",
    "El plazo máximo depende de la categoría. La mora (días de atraso) se calcula con una fecha de corte.",
    "La base impide dos préstamos abiertos del mismo equipo, incluso si llegan dos solicitudes simultáneas.",
    "Cada apertura y cada devolución quedan registradas una sola vez en una bitácora que alimentan triggers.",
    "Fuera de alcance: autenticación de usuarios, reservas futuras, multas en dinero e interfaz gráfica propia.",
]

# Descripción de cada columna (el generador exige una por cada columna real del catálogo).
DESCRIPCIONES = {
    "programa.id_programa": "Identificador sustituto del programa.",
    "programa.codigo": "Código corto institucional del programa (p. ej. IST).",
    "programa.nombre": "Nombre oficial del programa.",
    "programa.facultad": "Facultad o escuela a la que pertenece el programa.",
    "estudiante.id_estudiante": "Identificador sustituto del estudiante.",
    "estudiante.codigo": "Código estudiantil institucional.",
    "estudiante.documento": "Documento de identidad.",
    "estudiante.nombres": "Nombres del estudiante.",
    "estudiante.apellidos": "Apellidos del estudiante.",
    "estudiante.correo": "Correo institucional, con formato validado por CHECK.",
    "estudiante.id_programa": "Programa en el que está matriculado.",
    "estudiante.activo": "FALSE impide recibir nuevos préstamos.",
    "categoria.id_categoria": "Identificador sustituto de la categoría.",
    "categoria.nombre": "Nombre de la categoría (Portátil, Cámara…).",
    "categoria.descripcion": "Descripción libre de la categoría.",
    "categoria.dias_max_prestamo": "Plazo máximo de préstamo de la categoría (1–60 días).",
    "equipo.id_equipo": "Identificador sustituto del equipo físico.",
    "equipo.codigo_inventario": "Placa de inventario, única por equipo físico.",
    "equipo.numero_serie": "Serie del fabricante. Es única si existe y puede faltar en equipos antiguos.",
    "equipo.id_categoria": "Categoría del equipo; determina el plazo.",
    "equipo.marca": "Fabricante.",
    "equipo.modelo": "Modelo comercial.",
    "equipo.estado": "Estado físico: ACTIVO, MANTENIMIENTO o BAJA (no la disponibilidad).",
    "equipo.fecha_adquisicion": "Fecha en que se adquirió el equipo.",
    "prestamo.id_prestamo": "Identificador del préstamo.",
    "prestamo.id_estudiante": "Estudiante que recibe el equipo.",
    "prestamo.id_equipo": "Equipo físico prestado (uno por préstamo).",
    "prestamo.fecha_prestamo": "Momento de entrega.",
    "prestamo.fecha_limite": "Vencimiento pactado al prestar; debe ser posterior a la entrega.",
    "prestamo.fecha_devolucion": "NULL mientras el préstamo está abierto; no puede ser anterior a la entrega.",
    "prestamo.observacion": "Nota opcional de entrega o devolución.",
    "evento_prestamo.id_evento": "Identificador del evento.",
    "evento_prestamo.id_prestamo": "Préstamo al que pertenece el evento.",
    "evento_prestamo.tipo": "APERTURA o DEVOLUCION; UNIQUE(id_prestamo, tipo).",
    "evento_prestamo.fecha_evento": "Momento del hecho registrado.",
    "evento_prestamo.detalle": "Instantánea de auditoría escrita por el trigger (plazo, días de atraso); no es la fuente de verdad.",
    "evento_prestamo.usuario_bd": "Rol que inició la sesión (session_user): prestamos_api si vino de la API.",
}

TABLAS_ORDEN = ["programa", "estudiante", "categoria", "equipo", "prestamo", "evento_prestamo"]

RELACIONES = [
    ("programa", "estudiante", "1 : 0..N", "Un programa tiene muchos estudiantes; cada estudiante pertenece a uno."),
    ("categoria", "equipo", "1 : 0..N", "Una categoría agrupa muchos equipos; cada equipo tiene una."),
    ("estudiante", "prestamo", "1 : 0..N", "Un estudiante acumula préstamos en el tiempo."),
    ("equipo", "prestamo", "1 : 0..N", "Un equipo tiene historial de préstamos, pero como máximo uno abierto."),
    ("prestamo", "evento_prestamo", "1 : 1..2", "Cada préstamo tiene su APERTURA y, si se cerró, una DEVOLUCION."),
]

NORMALIZACION = [
    ("1FN", "Todos los atributos son atómicos y no hay grupos repetidos. Un préstamo es un solo equipo, en lugar de una lista de equipos dentro del préstamo."),
    ("2FN", "Todas las claves primarias son simples (SERIAL), así que ningún atributo depende de una parte de la clave. "
            "UNIQUE(id_prestamo, tipo) es una clave alternativa de evento_prestamo. Los demás atributos dependen de la clave completa."),
    ("3FN", "No hay dependencias transitivas. La facultad está en programa y no en estudiante. El plazo máximo "
            "está en categoria y no en equipo. Los datos del estudiante y del equipo no se copian en prestamo. "
            "fecha_limite es un hecho del préstamo que queda fijado al prestar y no cambia aunque luego cambie la "
            "política de la categoría. La disponibilidad y la mora no se guardan, se calculan con funciones. "
            "La bitácora evento_prestamo guarda a propósito una instantánea (fecha y detalle del momento) "
            "como registro de auditoría inmutable; los valores vigentes siempre se derivan de prestamo."),
]

OBJETOS = [
    ("fn_equipo_disponible(id)", "Función",
     "Devuelve TRUE si el equipo está ACTIVO y no tiene un préstamo abierto, y NULL si no existe.",
     "La disponibilidad se deriva en un solo lugar en vez de guardarla en una columna que podría quedar desactualizada.",
     "vw_catalogo_equipos, GET /equipos, sp_prestar_equipo"),
    ("fn_dias_atraso(id, corte)", "Función",
     "Calcula los días de atraso a una fecha de corte. Cuenta hasta la devolución si fue antes del corte y nunca da un valor negativo.",
     "La regla de mora es la misma para los reportes, la API y la bitácora, y permite consultar cortes históricos.",
     "vw_prestamos_activos, GET /prestamos/{id}?fecha_corte=, trigger de devolución"),
    ("sp_prestar_equipo", "Procedimiento",
     "Valida el estudiante, el equipo y el plazo, bloquea la fila del equipo (FOR UPDATE), inserta el préstamo y devuelve su id.",
     "Es una operación de varios pasos que debe ser atómica. No hace COMMIT interno: la transacción la abre quien llama (la API).",
     "POST /prestamos (201, 404, 409, 422)"),
    ("sp_devolver_equipo", "Procedimiento",
     "Bloquea el préstamo, rechaza una segunda devolución, registra la fecha y devuelve los días de atraso.",
     "La devolución y su evento se confirman o se revierten juntos. La prueba con BEGIN…ROLLBACK lo verifica.",
     "POST /prestamos/{id}/devolucion (200, 404, 409)"),
    ("vw_catalogo_equipos", "Vista",
     "Une equipo y categoría y añade el plazo máximo y la disponibilidad calculada.",
     "Da al cliente un catálogo listo para usar sin repetir JOINs ni reglas en la API.",
     "GET /equipos, /equipos/{id}, /reportes/catalogo"),
    ("vw_prestamos_activos", "Vista multitabla",
     "Une prestamo, estudiante, programa, equipo y categoria y añade los días de atraso y vencido (= al menos 1 día de atraso).",
     "Es el reporte operativo de la sala de préstamos: quién tiene qué y desde cuándo está vencido.",
     "GET /prestamos/activos, /reportes/prestamos-activos"),
    ("trg_prestamo_apertura", "Trigger AFTER INSERT",
     "Registra el evento APERTURA (equipo, estudiante, fecha límite). Si el préstamo se inserta ya cerrado, registra también la DEVOLUCION.",
     "Auditoría que no depende de la aplicación: también se registra un INSERT hecho desde psql. El rol de la API no puede modificar ni borrar la bitácora.",
     "GET /prestamos/{id}/eventos, /equipos/{id}/historial"),
    ("trg_prestamo_devolucion", "Trigger AFTER UPDATE",
     "Cuando fecha_devolucion pasa de NULL a un valor, registra el evento DEVOLUCION. Si se intenta cambiar una devolución ya registrada, la rechaza.",
     "Garantiza que la devolución se registre una sola vez, con el respaldo de UNIQUE(id_prestamo, tipo).",
     "GET /prestamos/{id}/eventos"),
]

ENDPOINTS = [
    ("GET", "/  (web Equipa)", "Portada 3D y consola, servidas por app con CSP y sin CDN"),
    ("GET", "/health", "Consulta real a PostgreSQL (versión, número de tablas y vistas)"),
    ("GET", "/equipos[?disponible=]", "Catálogo (vw_catalogo_equipos)"),
    ("GET", "/equipos/{id}", "Un equipo; 404 si no existe"),
    ("POST", "/equipos", "Crear (201); 409 si el código está repetido; 422 si la categoría no existe"),
    ("PUT", "/equipos/{id}", "Actualizar (200 / 404)"),
    ("DELETE", "/equipos/{id}", "204 si no tiene historial; 409 si la FK lo protege"),
    ("GET", "/equipos/{id}/historial", "Préstamos y eventos del equipo"),
    ("POST", "/prestamos", "CALL sp_prestar_equipo (201 / 404 / 409 / 422)"),
    ("POST", "/prestamos/{id}/devolucion", "CALL sp_devolver_equipo (200 / 404 / 409)"),
    ("GET", "/prestamos/{id}[?fecha_corte=]", "Préstamo con fn_dias_atraso"),
    ("GET", "/prestamos/{id}/eventos", "Bitácora escrita por los triggers"),
    ("GET", "/prestamos/activos", "Reporte vw_prestamos_activos"),
    ("GET", "/reportes/catalogo", "Disponibles por categoría"),
    ("GET", "/categorias, /estudiantes, /eventos/recientes", "Catálogos de apoyo y actividad reciente"),
]
