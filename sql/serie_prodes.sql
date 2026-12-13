-- Rodar com psql a partir de uma pasta contendo bases-juruena/ e amazonia-geolab/
BEGIN;
-- 1. Uma linha GeoJSON por arquivo original do WFS do INPE.
CREATE TEMP TABLE arquivos (doc jsonb) ON COMMIT DROP;
\copy arquivos FROM 'bases-juruena/prodes-2020.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
\copy arquivos FROM 'bases-juruena/prodes-2021.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
\copy arquivos FROM 'bases-juruena/prodes-2022.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
\copy arquivos FROM 'bases-juruena/prodes-2023.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
\copy arquivos FROM 'bases-juruena/prodes-2024.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
\copy arquivos FROM 'bases-juruena/prodes-2025.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')

-- 2. Transformar as feições em linhas. SIRGAS 2000 para o sistema do piloto.
CREATE TEMP TABLE recortes ON COMMIT DROP AS
WITH piloto AS (SELECT ST_Union(geom) AS geom FROM juruena.regioes_piloto),
poligonos AS MATERIALIZED (
 SELECT (f->'properties'->>'year')::int AS ano,
 ST_Transform(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(f->'geometry'),4674)),4326) AS geom
 FROM arquivos CROSS JOIN LATERAL jsonb_array_elements(doc->'features') f
)
SELECT d.ano, ST_CollectionExtract(ST_Intersection(d.geom,p.geom),3) AS geom
FROM poligonos d CROSS JOIN piloto p WHERE ST_Intersects(d.geom,p.geom);

-- 3. Dissolver sobreposições dentro de cada ano e converter m² em hectares.
CREATE TABLE IF NOT EXISTS juruena.serie_prodes (ano integer PRIMARY KEY, hectares double precision NOT NULL CHECK (hectares>=0));
INSERT INTO juruena.serie_prodes
SELECT ano, ST_Area(ST_Union(geom)::geography)/10000.0
FROM recortes WHERE NOT ST_IsEmpty(geom) GROUP BY ano
ON CONFLICT (ano) DO UPDATE SET hectares=EXCLUDED.hectares;

-- 4. LAG recupera o valor anterior. Não comparar anos separados por lacunas.
CREATE OR REPLACE VIEW juruena.evolucao_prodes AS
WITH historico AS (
 SELECT ano,hectares, LAG(hectares) OVER (ORDER BY ano) AS anterior
 FROM generate_series(2020,2025) AS calendario(ano)
 LEFT JOIN juruena.serie_prodes USING (ano)
)
SELECT ano,hectares,hectares-anterior AS saldo_ha,
 100.0*(hectares-anterior)/NULLIF(anterior,0) AS variacao_pct
FROM historico ORDER BY ano;

DO $$ BEGIN
 IF (SELECT count(DISTINCT ano) FROM recortes WHERE NOT ST_IsEmpty(geom))<>6
 OR (SELECT abs(hectares-(SELECT sum(prodes_ha) FROM juruena.prodes_por_municipio_2025))
 FROM juruena.serie_prodes WHERE ano=2025)>1
 THEN RAISE EXCEPTION 'Confira os anos e a área de controle de 2025'; END IF;
END $$;
TABLE juruena.evolucao_prodes;
\copy (SELECT jsonb_agg(s ORDER BY ano) FROM juruena.evolucao_prodes s) TO 'amazonia-geolab/assets/serie-prodes.json' WITH (FORMAT csv, DELIMITER E'\x01', QUOTE E'\x02')
COMMIT;


