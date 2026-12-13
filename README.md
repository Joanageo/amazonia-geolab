# JGCN Amazônia | Bacia do Juruena

[Explorar o mapa interativo](https://joanageo.github.io/amazonia-geolab/)

Primeiro atlas do [JGCN Portfólio](https://joanageo.github.io/), de [Joana Nascimento](https://github.com/Joanageo). Estudo independente sobre a distribuição do desmatamento e dos focos de calor em três regiões hidrográficas do Juruena. O recorte piloto usa limites simplificados.

## Como explorar

1. Escolha o PRODES em hectares ou em percentual e alterne entre 2020 e 2025. A escala de cores permanece fixa para cada indicador.
2. Clique em um município ou escolha seu nome na lista. As barras mostram a área anual em hectares, com escala própria para cada município.
3. Compare a contagem e a densidade dos focos de 2025. O ranking, os pontos de calor e os polígonos individuais do PRODES são de 2025.

## Dados e método

O PostGIS recorta os incrementos do PRODES pelo piloto e pela malha municipal do IBGE de 2025. A [consulta municipal](sql/serie_municipal.sql) dissolve sobreposições por município e ano. O percentual usa a área do trecho municipal dentro do piloto. Zero indica ausência de incremento mapeado na base. A soma municipal é conferida contra a [série do piloto](sql/serie_prodes.sql).

As consultas documentam o processamento e dependem das tabelas espaciais e dos GeoJSON anuais de origem. O site consome resultados estáticos e dispensa conexão ao banco. Para executar localmente, rode `python -m http.server 8000 --bind 127.0.0.1` na pasta do projeto e abra http://127.0.0.1:8000/.

Fontes e limitações estão na seção de referências da página. Cartografia com Leaflet e OpenStreetMap.
