// O navegador recebe seis linhas agregadas. Os polígonos ficam no GeoLab.
async function exibirSerie() {
  const leitura = document.querySelector('#leitura-serie');
  const ha = n => n.toLocaleString('pt-BR', {maximumFractionDigits:0});
  const pct = n => n.toLocaleString('pt-BR', {minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  try {
    const resposta = await fetch('assets/serie-prodes.json');
    if (!resposta.ok) throw Error('Série indisponível');
    const anos = await resposta.json();
    if (anos.length !== 6 || anos.some((d,i) => d.ano !== 2020+i || !Number.isFinite(d.hectares) || d.hectares <= 0))
      throw Error('Série incompleta');
    const pico = anos.reduce((a,b) => a.hectares > b.hectares ? a : b);
    const fim = anos[anos.length-1];
    const diferenca = 100*(fim.hectares/anos[0].hectares-1);
    leitura.textContent = 'A maior área desmatada da série foi registrada em '+pico.ano+' ('+ha(pico.hectares)+' ha). Após duas quedas consecutivas, o desmatamento chegou a '+ha(fim.hectares)+' ha em 2025, ainda '+pct(diferenca)+' acima de 2020.';
    for (const d of anos) {
      const linha = document.createElement('tr');
      const ano = document.createElement('th');
      ano.scope = 'row';
      ano.textContent = d.ano;
      const area = document.createElement('td');
      area.textContent = ha(d.hectares);
      area.style.setProperty('--barra',100*d.hectares/pico.hectares+'%');
      if (d === pico) linha.className = 'pico';
      const taxa = document.createElement('td');
      taxa.textContent = d.variacao_pct == null ? '—' : (d.variacao_pct>0?'+':'')+pct(d.variacao_pct);
      linha.append(ano,area,taxa);
      document.querySelector('#anos').append(linha);
    }
    document.querySelector('.serie').hidden = false;
  } catch (erro) {
    leitura.textContent = 'Não foi possível carregar a série anual do PRODES.';
    console.error(erro);
  }
}
exibirSerie();

