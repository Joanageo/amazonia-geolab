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

-- Repartir nas divisas do IBGE de 2025 e agrupar antes de medir.
CREATE TEMP TABLE medidas ON COMMIT DROP AS
WITH partes AS (
 SELECT m.cd_mun,r.ano,ST_CollectionExtract(ST_Intersection(m.geom,r.geom),3) geom
 FROM ibge.limites_municipais_2025_piloto m
 JOIN recortes r ON ST_Intersects(m.geom,r.geom)
)
SELECT cd_mun,ano,ST_Area(ST_Union(geom)::geography)/10000 AS ha
FROM partes GROUP BY cd_mun,ano;

-- Só preencher zeros depois de conferir os seis totais.
SELECT ano,sum(ha)-hectares AS diferenca_ha FROM medidas JOIN juruena.serie_prodes USING(ano) GROUP BY ano,hectares;
DO $$ BEGIN
 IF (SELECT count(DISTINCT ano) FROM medidas)<>6 OR EXISTS (
 SELECT ano FROM medidas JOIN juruena.serie_prodes USING(ano)
 GROUP BY ano,hectares HAVING abs(sum(ha)-hectares)>1)
 THEN RAISE EXCEPTION 'Conferir totais do piloto'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS juruena.prodes_municipal_anual (
 cd_mun text, ano int, prodes_ha double precision NOT NULL CHECK(prodes_ha>=0),
 prodes_pct double precision NOT NULL CHECK(prodes_pct BETWEEN 0 AND 100),
 PRIMARY KEY(cd_mun,ano));
INSERT INTO juruena.prodes_municipal_anual
SELECT m.cd_mun,a.ano,COALESCE(d.ha,0),100*COALESCE(d.ha,0)/NULLIF(m.area_km2*100,0)
FROM juruena.densidade_focos_2025 m CROSS JOIN generate_series(2020,2025) a(ano)
LEFT JOIN medidas d ON m.cd_mun=d.cd_mun AND a.ano=d.ano
ON CONFLICT (cd_mun,ano) DO UPDATE SET prodes_ha=excluded.prodes_ha,prodes_pct=excluded.prodes_pct;
\copy (SELECT jsonb_object_agg(cd_mun,serie) FROM (SELECT cd_mun,jsonb_object_agg(ano,jsonb_build_object('prodes_ha',prodes_ha,'prodes_pct',prodes_pct)) serie FROM juruena.prodes_municipal_anual WHERE ano BETWEEN 2020 AND 2025 GROUP BY cd_mun) s) TO 'amazonia-geolab/assets/prodes-municipal.json'
COMMIT;

