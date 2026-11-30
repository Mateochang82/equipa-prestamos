-- Exporta el diccionario real (columnas y restricciones) en JSON para docs/build_docs.py.
-- Uso: docker compose exec -T db psql -U prestamos_app -d prestamos -At -f - < scripts/exportar_catalogo.sql > docs/catalogo_bd.json
SELECT json_build_object(
  'columnas', (SELECT json_agg(json_build_object(
        'tabla', c.table_name, 'columna', c.column_name,
        'tipo', CASE WHEN c.data_type = 'character varying' THEN 'VARCHAR(' || c.character_maximum_length || ')'
                     WHEN c.data_type = 'timestamp with time zone' THEN 'TIMESTAMPTZ'
                     WHEN c.column_default LIKE 'nextval%' AND c.data_type = 'integer' THEN 'SERIAL'
                     ELSE upper(c.data_type) END,
        'nulo', c.is_nullable = 'YES',
        'defecto', CASE WHEN c.column_default LIKE 'nextval%' THEN NULL ELSE c.column_default END,
        'orden', c.ordinal_position) ORDER BY c.table_name, c.ordinal_position)
      FROM information_schema.columns c
      JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'),
  'restricciones', (SELECT json_agg(json_build_object(
        'tabla', conrelid::regclass::text, 'nombre', conname, 'tipo', contype,
        'definicion', pg_get_constraintdef(oid)) ORDER BY conrelid::regclass::text, contype, conname)
      FROM pg_constraint WHERE connamespace = 'public'::regnamespace),
  'indices', (SELECT json_agg(json_build_object('nombre', indexname, 'definicion', indexdef) ORDER BY indexname)
      FROM pg_indexes WHERE schemaname = 'public')
);
