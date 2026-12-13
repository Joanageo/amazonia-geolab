// O Leaflet cuida do zoom, da navegação e do desenho dos polígonos.
const mapa = L.map('mapa', {zoomSnap:0.25, scrollWheelZoom:false}).setView([-11,-58],6);
// A escala acompanha o zoom. O botão alterna apenas o fundo cartográfico.
L.control.scale({imperial:false, maxWidth:110}).addTo(mapa);
const aviso = document.querySelector('#aviso');
let falhaFundo = false;
const fundo = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom:19
}).addTo(mapa);
const base = L.control({position:'topright'});
base.onAdd = () => {
  const botao = L.DomUtil.create('button','alternar-base');
  L.DomEvent.disableClickPropagation(botao);
  botao.textContent = 'Fundo neutro';
  botao.setAttribute('aria-pressed','true');
  botao.title = 'Alternar entre fundo neutro e cores originais';
  botao.onclick = () => {
    const neutro = mapa.getContainer().classList.toggle('neutro');
    botao.setAttribute('aria-pressed',String(neutro));
    botao.textContent = neutro ? 'Fundo neutro' : 'Fundo original';
  };
  return botao;
};
mapa.getContainer().classList.add('neutro');
base.addTo(mapa);
fundo.on('tileerror', () => {
  if (!falhaFundo) {
    falhaFundo = true;
    const nota = document.createElement('small');
    nota.textContent = 'Mapa de fundo indisponível em parte ou no todo. Limites locais em exibição.';
    aviso.after(nota);
  }
});

// Cada feição do GeoJSON tem um nome, uma área e uma geometria.
const cores = {'Alto Juruena':'#b33419','Baixo Juruena':'#21558b','Arinos':'#564491'};
async function carregarRegioes() {
  const resposta = await fetch('assets/juruena.geojson');
  if (!resposta.ok) throw Error('GeoJSON indisponível');
  const dados = await resposta.json();
  const regioes = L.geoJSON(dados, {
    style: f => ({color:cores[f.properties.DMI_NM],weight:2,fillOpacity:0.32})
  }).addTo(mapa);
  const botoes = new Map();
  let geral = true;
  const enquadrar = () => mapa.fitBounds(regioes.getBounds(), {padding:[20,30],animate:false});
  mapa.on('dragstart zoomstart', () => { geral = false; });
  // Reajustar apenas a visão geral quando a área disponível mudar.
  const tamanho = new ResizeObserver(() => {
    mapa.invalidateSize({pan:false});
    if (geral) {
      enquadrar();
      geral = true;
    }
  });
  tamanho.observe(mapa.getContainer());
  limparRegiao = () => regioes.eachLayer(camada => {
    camada.setStyle({fillOpacity:0.32});
    botoes.get(camada).setAttribute('aria-pressed','false');
  });
  function selecionar(alvo) {
    document.querySelector('#localizar').value = '';
    mapa.closePopup();
    if (alvo) mapa.fitBounds(alvo.getBounds(), {padding:[12,12],animate:false});
    else enquadrar();
    geral = !alvo;
    regioes.eachLayer(camada => {
      camada.setStyle({fillOpacity:!alvo ? 0.32 : alvo === camada ? 0.52 : 0.09});
      botoes.get(camada).setAttribute('aria-pressed', String(alvo === camada));
    });
    const p = alvo?.feature.properties;
    aviso.textContent = p ? p.DMI_NM+' · '+p.DMI_AR_KM2.toLocaleString('pt-BR',{maximumFractionDigits:2})+' km² · Código '+p.DMI_CD : 'Visão geral das três unidades.';
  }
  regioes.eachLayer(camada => {
    const nome = camada.feature.properties.DMI_NM;
    const botao = document.createElement('button');
    botao.textContent = nome;
    botao.style.setProperty('--cor',cores[nome]);
    botao.onclick = () => selecionar(camada);
    botoes.set(camada,botao);
    document.querySelector('#legenda').append(botao);
    camada.bindTooltip(nome).on('click',botao.onclick);
  });
  document.querySelector('#voltar').onclick = () => selecionar(null);
  selecionar(null);
}
carregarRegioes().catch(() => { aviso.textContent='Não foi possível ler os limites. Abra a página pelo servidor local.'; });

/* Um painel acima das bacias para cada camada temática. */
async function criarCamada(id, titulo, campo, cor, ordem) {
  const controle = document.getElementById(id);
  const total = document.getElementById(id + '-total');
  try {
    const resposta = await fetch('assets/' + id + '.geojson');
    if (!resposta.ok) throw Error('Dados indisponíveis');
    const dados = await resposta.json();
    mapa.createPane(id).style.zIndex = ordem;

    const municipal = id === 'municipios';
    const camada = L.geoJSON(dados, {
      pane: id,
      pointToLayer: (feicao, posicao) => L.circleMarker(posicao, {pane:id, radius:4}),
      style: id === 'focos' ? {color:'#fff5df',weight:0.8,fillColor:cor,fillOpacity:0.88}
        : municipal ? {color:cor, weight:1.5, dashArray:'3 4', fillOpacity:0}
        : id === 'prodes'
        ? {color:cor, weight:2, fillColor:'#ff8216', fillOpacity:0.85}
        : {color:cor, weight:2, fillOpacity:0.55, dashArray:id === 'uc' ? '6 3' : null},
      onEachFeature(feicao, poligono) {
        const atributos = feicao.properties;
        const ficha = document.createElement('div');
        const nome = document.createElement('strong');
        nome.textContent = atributos.nome;
        ficha.append(nome, document.createElement('br'), titulo, document.createElement('br'),
          campo + ': ' + (atributos.detalhe || 'Não informado'));
        poligono.bindPopup(ficha, {maxWidth:210});
        if (municipal) {
          poligono.bindTooltip(atributos.nome, {sticky:true, className:'dica'});
          poligono.on('mouseover', () => poligono.setStyle({weight:2.5}));
          poligono.on('mouseout', () => poligono.setStyle({weight:poligono.options.fillOpacity ? 0.85 : 1.5}));
        }
      }
    });

    // A caixa muda apenas a visibilidade. O arquivo é lido uma única vez.
    function atualizarVisibilidade() {
      if (controle.checked) {
        camada.addTo(mapa);
      } else {
        mapa.removeLayer(camada);
      }
    }
    controle.addEventListener('change', atualizarVisibilidade);
    atualizarVisibilidade();
    total.textContent = dados.features.length.toLocaleString('pt-BR');
    controle.disabled = false;
    if (municipal) {
      configurarCoropletico(camada, controle);
      const lista = document.querySelector('#localizar');
      const municipios = camada.getLayers().sort((a,b) =>
        a.feature.properties.nome.localeCompare(b.feature.properties.nome,'pt-BR'));
      municipios.forEach((item, indice) => lista.add(new Option(item.feature.properties.nome,indice)));
      lista.disabled = false;
      lista.onchange = () => {
        if (!lista.value) return document.querySelector('#voltar').click();
        const item = municipios[lista.value];
        if (!controle.checked) controle.click();
        mapa.fitBounds(item.getBounds(), {padding:[10,10],maxZoom:12,animate:false});
        item.openPopup();
        aviso.textContent = 'Município em foco: ' + item.feature.properties.nome;
        limparRegiao();
      };
      controle.addEventListener('change', () => { if (!controle.checked) lista.value = ''; });
    }
    if (id === 'prodes') {
      const exemplo = document.querySelector('#exemplo');
      exemplo.disabled = false;
      exemplo.onclick = () => {
        limparRegiao();
        document.querySelector('#localizar').value = '';
        aviso.textContent = 'Exemplo de incremento do PRODES 2025.';
        controle.checked = true;
        atualizarVisibilidade();
        const poligono = camada.getLayers()[0];
        mapa.fitBounds(poligono.getBounds(), {maxZoom:13, animate:false});
        poligono.openPopup();
      };
    }
  } catch (erro) {
    controle.checked = false;
    total.textContent = 'Indisponível';
    console.error(titulo, erro);
  }
}

criarCamada('ti', 'Terra Indígena', 'Fase', '#862052', 420);
criarCamada('uc', 'Unidade de Conservação', 'Esfera', '#165488', 430);
criarCamada('prodes', 'Incremento de desmatamento', 'Data da imagem', '#c74300', 440);
criarCamada('municipios', 'Município', 'Código IBGE', '#202442', 410);
criarCamada('focos', 'INPE · Satélite de referência', 'Data da passagem', '#d00020', 450);

let limparRegiao = () => {};


/* O código IBGE liga cada polígono aos valores exportados do PostGIS. */
const faixas = {
  prodes_ha: [
    [0,'0','#e6e5df'], [100,'>0 a 100','#fbe3ac'], [500,'>100 a 500','#e7b468'],
    [1000,'>500 a 1.000','#c67942'], [3000,'>1.000 a 3.000','#944332'], [Infinity,'>3.000','#50203b']
  ],
  prodes_pct: [
    [0,'0','#e6e5df'], [0.05,'>0 a 0,05','#fbe3ac'], [0.1,'>0,05 a 0,10','#e7b468'],
    [0.2,'>0,10 a 0,20','#c67942'], [0.5,'>0,20 a 0,50','#944332'], [Infinity,'>0,50','#50203b']
  ],
  densidade: [
    [0,'0','#e6e5df'], [5,'>0 a 5','#ffe5ac'], [10,'>5 a 10','#ffb351'],
    [15,'>10 a 15','#ee6635'], [30,'>15 a 30','#ae2844'], [Infinity,'>30','#501335']
  ],
  focos_2025: [
    [0,'0','#e6e5df'], [10,'1–10','#ffdd8b'], [50,'11–50','#f89740'],
    [100,'51–100','#dc5129'], [200,'101–200','#a32039'], [Infinity,'201 ou mais','#501335']
  ]
};

async function configurarCoropletico(camada, controle) {
  const seletor = document.querySelector('#tematico');
  const escala = document.querySelector('#escala');
  const leitura = document.querySelector('#leitura');
  const formatar = valor => valor.toLocaleString('pt-BR',{minimumFractionDigits:2, maximumFractionDigits:2});
  try {
    const resposta = await fetch('assets/indicadores-2025.json?v=9');
    if (!resposta.ok) throw Error('Indicadores indisponíveis');
    const tabela = await resposta.json();
    const ano = document.querySelector('#ano');
    const series = await (await fetch('assets/prodes-municipal.json')).json();
    camada.eachLayer(item => {
      const municipio = item.feature.properties;
      const dados = tabela[municipio.detalhe];
      if (!dados || !Number.isFinite(dados.densidade) || !(dados.area_km2 > 0)
          || !Number.isFinite(dados.prodes_ha) || !Number.isFinite(dados.prodes_pct)
          || !Number.isInteger(dados.focos_2025)) throw Error('Indicador municipal inválido');
      municipio.indicadores = dados;
      const serie = series[municipio.detalhe];
      if (![...ano.options].every(o => Number.isFinite(serie?.[o.value]?.prodes_ha) &&
          Number.isFinite(serie[o.value].prodes_pct))) throw Error('Histórico incompleto');
      const ficha = item.getPopup().getContent();
      ficha.append(document.createElement('br'), dados.focos_2025 + ' focos em 2025',
        document.createElement('br'), 'Área no piloto: ' + formatar(dados.area_km2) + ' km²',
        document.createElement('br'), formatar(dados.densidade) + ' focos/1.000 km²');
      const resumo = document.createElement('div');
      const grafico = document.createElement('table');
      grafico.className = 'historico';
      grafico.createCaption().textContent = 'PRODES · hectares por ano';
      const max = Math.max(...Object.values(serie).map(d => d.prodes_ha));
      for (const [chave, d] of Object.entries(serie)) {
        const linha = grafico.insertRow();
        linha.insertCell().textContent = chave;
        const barra = linha.insertCell();
        barra.style.setProperty('--medida', (max ? 100*d.prodes_ha/max : 0)+'%');
        linha.insertCell().textContent = formatar(d.prodes_ha);
      }
      ficha.append(resumo,grafico);
      item.atualizarSerie = chave => {
        const d = serie[chave];
        resumo.textContent = 'PRODES '+chave+' · '+formatar(d.prodes_pct)+'% do trecho';
        for (const linha of grafico.rows)
          linha.classList.toggle('atual',linha.cells[0].textContent === chave);
        if (item.isPopupOpen()) item.getPopup().update();
        return d;
      };
    });
    // Um único seletor controla as cores, a legenda e o texto sob o cursor.
    function pintar() {
      const indicador = seletor.value;
      const classes = faixas[indicador];
      ano.disabled = !indicador.startsWith('prodes_');
      const chave = ano.disabled ? '2025' : ano.value;
      if (ano.disabled) ano.value = chave;
      // As medidas do piloto permanecem estáveis durante o zoom.
      const balanco = document.querySelector('#balanco');
      balanco.hidden = !classes || !controle.checked;
      if (!balanco.hidden) {
        const fogo = ['densidade','focos_2025'].includes(indicador);
        const total = fogo ? 'focos_2025' : 'prodes_ha';
        const linhas = camada.getLayers().map(item => {
          const {nome, detalhe, indicadores} = item.feature.properties;
          return {nome, ...indicadores, ...series[detalhe][chave]};
        });
        const soma = linhas.reduce((n,m) => n + m[total],0);
        const maior = linhas.reduce((a,b) => a[indicador] >= b[indicador] ? a : b);
        const unidades = {prodes_ha:' ha',prodes_pct:'%',densidade:' por 1.000 km²',focos_2025:' focos'};
        document.querySelector('#periodo').textContent = (fogo ? 'Focos' : 'PRODES')+' · piloto '+chave;
        document.querySelector('#soma').textContent = Math.round(soma).toLocaleString('pt-BR')+unidades[total];
        document.querySelector('#abrangencia').textContent = fogo ? 'Municípios com focos' : 'Municípios com desmatamento';
        document.querySelector('#quantidade').textContent = linhas.filter(m => m[total]>0).length+' de '+linhas.length;
        document.querySelector('#maior').textContent = maior.nome+' · '+maior[indicador].toLocaleString('pt-BR',{maximumFractionDigits:2})+unidades[indicador];
      }
      escala.replaceChildren();
      escala.hidden = !classes || !controle.checked;
      leitura.textContent = !controle.checked ? 'Camada municipal desativada.' :
        indicador === 'prodes_ha' ? 'Incremento PRODES '+chave+' em hectares (ha) dentro do piloto. Cinza: zero mapeado.' :
        indicador === 'prodes_pct' ? 'Incremento PRODES '+chave+' em % do trecho municipal dentro do piloto. Cinza: zero mapeado.' :
        indicador === 'densidade' ? 'Focos de 2025 por 1.000 km² no recorte. O cinza indica zero detecções.' :
        indicador === 'focos_2025' ? 'Total de focos de 2025 no recorte, sem ajuste por área. O cinza indica zero detecções.' :
        'Clique em um município para consultar os quatro indicadores.';
      for (const [, rotulo, cor] of classes || []) {
        const faixa = document.createElement('span');
        faixa.style.setProperty('--cor', cor);
        faixa.textContent = rotulo;
        escala.append(faixa);
      }
      camada.eachLayer(item => {
        const anual = item.atualizarSerie(chave);
        const {nome, indicadores} = item.feature.properties;
        if (!classes) {
          item.setStyle({color:'#202442',weight:1.5,dashArray:'3 4',fillOpacity:0});
          item.setTooltipContent(nome);
          return;
        }
        const valor = anual[indicador] ?? indicadores[indicador];
        const cor = classes.find(([limite]) => valor <= limite)[2];
        item.setStyle({color:'#47323a',weight:0.85,dashArray:null,fillColor:cor,fillOpacity:0.95});
        const texto = indicador === 'prodes_ha' ? formatar(valor)+' ha' :
          indicador === 'prodes_pct' ? formatar(valor)+'% do recorte' :
          indicador === 'densidade' ? formatar(valor)+' focos/1.000 km²' : valor+' focos';
        item.setTooltipContent(nome + ' · ' + chave + ' · ' + texto);
      });
    }
    seletor.disabled = false;
    seletor.onchange = () => {
      if (!controle.checked) controle.click();
      else pintar();
    };
    ano.onchange = seletor.onchange;
    controle.addEventListener('change', pintar);
    pintar();
    compararMunicipios(camada, seletor);
  } catch (erro) {
    escala.textContent = 'Indicadores indisponíveis. Exibindo apenas os limites.';
    console.error(erro);
  }
}

// Mapa independente para comparar limites sem mudar a escala do estudo.
const contexto = L.map('contexto', {scrollWheelZoom:false}).setView([-5,-62],3);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: fundo.options.attribution, maxZoom:19
}).addTo(contexto);
const recortes = L.featureGroup().addTo(contexto);
async function adicionarLimite(id, estilo, ordem) {
  const caixa = document.getElementById(id);
  try {
    const resposta = await fetch('assets/' + id + '.geojson');
    if (!resposta.ok) throw Error(id);
    contexto.createPane(id).style.zIndex = ordem;
    const limite = L.geoJSON(await resposta.json(), {pane:id, interactive:false,style:estilo});
    if (caixa) {
      caixa.disabled = false;
      caixa.onchange = () => caixa.checked ? limite.addTo(recortes) : recortes.removeLayer(limite);
    }
    if (!caixa || caixa.checked) limite.addTo(recortes);
    return limite.getBounds();
  } catch {
    if (caixa) caixa.checked = false;
    document.querySelector('#amazonia small').prepend('Limite indisponível: ' + id + '. ');
  }
}
Promise.all([
  adicionarLimite('pan',{color:'#21558b',fillOpacity:0.19,weight:3},410),
  adicionarLimite('legal',{color:'#462066',dashArray:'8 5',fillOpacity:0.09,weight:3},420),
  adicionarLimite('juruena',{color:'#8c1515',fillColor:'#e73622',fillOpacity:0.9,weight:1},430)
]).then(limites => {
  const extensao = L.latLngBounds([]);
  limites.filter(Boolean).forEach(l => extensao.extend(l));
  if (!extensao.isValid()) return;
  const recentrar = () => contexto.fitBounds(extensao,{padding:[12,12],animate:false});
  document.querySelector('#recentrar').onclick = recentrar;
  recentrar();
});


/* A comparação usa os mesmos valores e o mesmo recorte do mapa. */
function compararMunicipios(camada, seletor) {
  const ordem = document.querySelector('#ordenar');
  const ranking = document.querySelector('#ranking');
  const lista = document.querySelector('#localizar');
  const dados = camada.getLayers().map(item => item.feature.properties);
  const numero = (valor, casas) => valor.toLocaleString('pt-BR', {maximumFractionDigits:casas});
  function atualizar() {
    const chave = ordem.value;
    const fogo = ['densidade','focos_2025'].includes(chave);
    const valor = m => m.indicadores[chave];
    const cinco = [...dados].sort((a,b) => valor(b)-valor(a)).slice(0,5);
    ranking.replaceChildren();
    for (const m of cinco) {
      const d = m.indicadores;
      const linha = document.createElement('button');
      const nome = document.createElement('strong');
      nome.textContent = m.nome;
      const numeros = document.createElement('span');
      const par = fogo ? [numero(d.focos_2025,0)+' focos', numero(d.densidade,1)+' por 1.000 km²']
                       : [numero(d.prodes_ha,1)+' ha', numero(d.prodes_pct,3)+'%'];
      if (chave === 'densidade' || chave === 'prodes_pct') par.reverse();
      numeros.textContent = par.join(' · ');
      linha.style.setProperty('--largura',100*valor(m)/(valor(cinco[0]) || 1)+'%');
      linha.append(nome,numeros);
      linha.onclick = () => {
        document.querySelector('#ano').value = '2025';
        seletor.value = chave;
        seletor.dispatchEvent(new Event('change'));
        lista.value = [...lista.options].find(op => op.text === m.nome).value;
        lista.dispatchEvent(new Event('change'));
        document.querySelector('#mapa').scrollIntoView({block:'center'});
      };
      ranking.append(linha);
    }
  }
  ordem.disabled = false;
  ordem.onchange = atualizar;
  atualizar();
}
