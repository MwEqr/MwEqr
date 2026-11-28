// Gera o cartão de atividade do perfil a partir do gráfico público de contribuições:
// atividade-claro.svg e atividade-escuro.svg para o computador e atividade-celular.svg,
// que escolhe o tema por dentro. Roda sem dependências.
//
// Uso: GITHUB_TOKEN=... USUARIO=MwEqr node .github/scripts/atividade.mjs <pasta-de-saida>

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const pastaSaida = process.argv[2] || 'saida';
const usuario = process.env.USUARIO || 'MwEqr';
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error('falta GITHUB_TOKEN');
  process.exit(1);
}

const TEMAS = {
  claro: { fundo: '#F6F7F9', borda: '#D7DCE5', texto: '#091415', suave: '#30484A', acentoTexto: '#C11D17', frio: '#67A3E1', brilho: 0.20 },
  escuro: { fundo: '#091415', borda: '#1B3D40', texto: '#F6F7F9', suave: '#C4C8CF', acentoTexto: '#EA5852', frio: '#67A3E1', brilho: 0.09 },
};

// ---------- dados ----------

const CONSULTA = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

async function calendario() {
  const resposta = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'perfil-atividade' },
    body: JSON.stringify({ query: CONSULTA, variables: { login: usuario } }),
  });
  if (!resposta.ok) throw new Error(`a API respondeu ${resposta.status}`);
  const corpo = await resposta.json();
  if (corpo.errors) throw new Error(`a API recusou a consulta: ${corpo.errors.map((e) => e.message).join('; ')}`);
  return corpo.data.user.contributionsCollection.contributionCalendar;
}

function medir(cal) {
  const dias = cal.weeks.flatMap((s) => s.contributionDays).sort((a, b) => a.date.localeCompare(b.date));
  if (dias.length < 300) throw new Error(`o calendário veio com ${dias.length} dias; esperava um ano inteiro`);
  const ativos = dias.filter((d) => d.contributionCount > 0).length;
  let maior = 0;
  let corrida = 0;
  for (const d of dias) {
    corrida = d.contributionCount > 0 ? corrida + 1 : 0;
    maior = Math.max(maior, corrida);
  }
  // o dia de hoje ainda sem contribuição não quebra a sequência
  let i = dias.length - 1;
  if (dias[i].contributionCount === 0) i -= 1;
  let atual = 0;
  for (; i >= 0 && dias[i].contributionCount > 0; i -= 1) atual += 1;
  return { total: cal.totalContributions, ativos, atual, maior };
}

// ---------- texto ----------

const FONTE = JSON.parse(fs.readFileSync(path.join(AQUI, 'fonte-atividade.json'), 'utf8'));

function largura(texto, peso, tam, esp = 0) {
  const avancos = FONTE.pesos[peso].avancos;
  let soma = 0;
  for (const c of texto) soma += avancos[c] ?? avancos['0'];
  return (soma * tam) / FONTE.unidadesPorEm + esp * [...texto].length;
}

function quebrar(conteudo, maximo, peso, tam) {
  const linhas = [];
  let atual = '';
  for (const palavra of conteudo.split(' ')) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (largura(tentativa, peso, tam) <= maximo) atual = tentativa;
    else {
      if (atual) linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

function esc(texto) {
  return String(texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[^\x00-\x7F]/gu, (c) => `&#x${c.codePointAt(0).toString(16).toUpperCase()};`);
}

const n = (v) => Number(v.toFixed(2));
const formatar = (v) => new Intl.NumberFormat('pt-BR').format(v);
const plural = (v, um, varios) => (v === 1 ? um : varios);

function texto(conteudo, { x, y, peso = 400, tam, cor, esp = 0, ancora = 'start' }) {
  return `<text x="${n(x)}" y="${n(y)}" font-size="${tam}" font-weight="${peso}" fill="${cor}"`
    + (esp ? ` letter-spacing="${esp}"` : '')
    + (ancora !== 'start' ? ` text-anchor="${ancora}"` : '')
    + `>${esc(conteudo)}</text>`;
}

// ---------- desenho ----------

function cabecalho(L, A, titulo, cssExtra = '') {
  const faces = [400, 600, 700].map((p) => `@font-face{font-family:"${FONTE.familia}";font-weight:${p};src:url(data:font/woff2;base64,${FONTE.pesos[p].woff2}) format("woff2")}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}" role="img">\n`
    + `<title>${esc(titulo)}</title>\n`
    + `<style>${faces}text{font-family:"${FONTE.familia}",${FONTE.pilha}}${cssExtra}</style>\n`;
}

function defsFundo(t, L, A) {
  return `<clipPath id="recorte"><rect width="${L}" height="${A}" rx="16"/></clipPath>`
    + `<radialGradient id="brilho"><stop offset="0" stop-color="${t.frio}" stop-opacity="${t.brilho}"/><stop offset="1" stop-color="${t.frio}" stop-opacity="0"/></radialGradient>`;
}

function corpoFundo(t, L, A) {
  return `<rect width="${L}" height="${A}" rx="16" fill="${t.fundo}"/>\n`
    + `<g clip-path="url(#recorte)"><ellipse cx="${n(L * 0.12)}" cy="0" rx="${n(L * 0.45)}" ry="${n(A * 0.9)}" fill="url(#brilho)"/></g>\n`
    + `<rect x=".5" y=".5" width="${L - 1}" height="${A - 1}" rx="15.5" fill="none" stroke="${t.borda}"/>\n`;
}

// número grande com a unidade menor ao lado ("12" + "dias")
function numero(m, { x, y, tamNumero, tamUnidade, t }) {
  let svg = texto(m.valor, { x, y, peso: 700, tam: tamNumero, cor: t.texto, esp: -tamNumero * 0.025 });
  if (m.unidade) {
    const fim = x + largura(m.valor, 700, tamNumero, -tamNumero * 0.025);
    svg += texto(m.unidade, { x: fim + tamUnidade * 0.4, y, peso: 600, tam: tamUnidade, cor: t.suave });
  }
  return svg;
}

const problemas = [];
const TITULO = 'Atividade no GitHub';

function cartaoPC(metricas, t, quando) {
  const L = 880, A = 188;
  let svg = cabecalho(L, A, TITULO) + `<defs>${defsFundo(t, L, A)}</defs>\n` + corpoFundo(t, L, A);
  svg += texto('ATIVIDADE NO GITHUB', { x: 32, y: 44, peso: 600, tam: 12, esp: 1.5, cor: t.acentoTexto });
  svg += texto(`atualizado em ${quando}`, { x: L - 32, y: 44, tam: 12, cor: t.suave, ancora: 'end' });
  const coluna = (L - 64) / metricas.length;
  metricas.forEach((m, i) => {
    const x = 32 + i * coluna + (i ? 22 : 0);
    if (i) svg += `<path d="M${n(32 + i * coluna)} 76V156" stroke="${t.borda}"/>\n`;
    svg += numero(m, { x, y: 118, tamNumero: 40, tamUnidade: 17, t });
    svg += texto(m.rotulo, { x, y: 148, tam: 14, cor: t.suave });
    const limite = 32 + (i + 1) * coluna - 12;
    if (x + largura(m.rotulo, 400, 14) > limite) problemas.push(`PC: rótulo "${m.rotulo}" passa da coluna`);
    if (x + largura(m.valor, 700, 40) + (m.unidade ? 50 : 0) > limite) problemas.push(`PC: número "${m.valor}" passa da coluna`);
  });
  return svg + '</svg>\n';
}

const CELULAR = { L: 640, A: 506 };

function corpoCelular(metricas, t, quando) {
  const { L, A } = CELULAR;
  let svg = corpoFundo(t, L, A);
  svg += texto('ATIVIDADE NO GITHUB', { x: 44, y: 72, peso: 600, tam: 22, esp: 2.4, cor: t.acentoTexto });
  svg += `<path d="M${L / 2} 112V422M44 282H${L - 44}" stroke="${t.borda}"/>\n`;
  metricas.forEach((m, i) => {
    const coluna = i % 2;
    const linha = Math.floor(i / 2);
    const x = coluna ? L / 2 + 32 : 44;
    const y = 180 + linha * 172;
    const limite = coluna ? L - 32 : L / 2 - 16;
    svg += numero(m, { x, y, tamNumero: 62, tamUnidade: 26, t });
    const linhas = m.linhasCelular ?? quebrar(m.rotulo, limite - x, 400, 23);
    if (linhas.length > 2) problemas.push(`celular: rótulo "${m.rotulo}" passa de duas linhas`);
    for (const l of linhas) if (x + largura(l, 400, 23) > limite) problemas.push(`celular: "${l}" passa da coluna`);
    linhas.forEach((l, k) => { svg += texto(l, { x, y: y + 42 + k * 30, tam: 23, cor: t.suave }); });
  });
  svg += texto(`atualizado em ${quando}`, { x: 44, y: A - 34, tam: 20, cor: t.suave });
  return svg;
}

// Um arquivo só com os dois temas: o README não pode citar o tema na versão de celular
// (o GitHub reescreve essas fontes quando a conta tem tema fixo), então ela escolhe por dentro.
function cartaoCelular(metricas, quando) {
  const { L, A } = CELULAR;
  const prefixar = (s) => s.replace(/id="([^"]+)"/g, 'id="e-$1"').replace(/url\(#([^)]+)\)/g, 'url(#e-$1)');
  const alternar = '.te{display:none}@media (prefers-color-scheme:dark){.tc{display:none}.te{display:inline}}';
  return cabecalho(L, A, TITULO, alternar)
    + `<defs>${defsFundo(TEMAS.claro, L, A)}${prefixar(defsFundo(TEMAS.escuro, L, A))}</defs>\n`
    + `<g class="tc">\n${corpoCelular(metricas, TEMAS.claro, quando)}</g>\n`
    + `<g class="te">\n${prefixar(corpoCelular(metricas, TEMAS.escuro, quando))}</g>\n`
    + '</svg>\n';
}

// ---------- execução ----------

const medida = medir(await calendario());
const metricas = [
  { valor: formatar(medida.total), rotulo: 'contribuições em 12 meses', linhasCelular: ['contribuições', 'em 12 meses'] },
  { valor: formatar(medida.ativos), rotulo: 'dias com contribuição' },
  { valor: formatar(medida.atual), unidade: plural(medida.atual, 'dia', 'dias'), rotulo: 'sequência atual' },
  { valor: formatar(medida.maior), unidade: plural(medida.maior, 'dia', 'dias'), rotulo: 'maior sequência' },
];
const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date());

const arquivos = {
  'atividade-claro.svg': cartaoPC(metricas, TEMAS.claro, quando),
  'atividade-escuro.svg': cartaoPC(metricas, TEMAS.escuro, quando),
  'atividade-celular.svg': cartaoCelular(metricas, quando),
};
if (problemas.length) {
  console.error(problemas.join('\n'));
  process.exit(1);
}
fs.mkdirSync(pastaSaida, { recursive: true });
for (const [nome, svg] of Object.entries(arquivos)) fs.writeFileSync(path.join(pastaSaida, nome), svg);
console.log(`atividade de ${usuario}: ${JSON.stringify(medida)} (${quando})`);
