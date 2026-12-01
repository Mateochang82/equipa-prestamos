# Imagen de la base de datos para Railway (el contexto de construcción es la raíz del repositorio).
# En Docker Compose, sql/ se monta como volumen; en Railway no hay montajes desde el repositorio,
# así que los mismos scripts se copian dentro de la imagen. Se ejecutan una sola vez, en el
# primer arranque, cuando el volumen de datos está vacío.
FROM postgres:16.6-alpine
ENV TZ=America/Bogota PGTZ=America/Bogota
COPY sql/ /docker-entrypoint-initdb.d/
