// Gera a arte do README do perfil: banner (PC e celular), cartões dos produtos,
// ícones da stack, a fonte do cartão de atividade e o próprio README.md.
//
// Cada SVG leva embutidas só as letras que usa da Inter e da JetBrains Mono (licença OFL),
// em woff2, para o desenho sair igual em qualquer sistema. Os ícones da stack vêm do
// Simple Icons (CC0) e os desenhos dos produtos do Lucide (ISC).
//
// Uso, nesta pasta: npm install && npm run arte

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fontkit from 'fontkit';
import subsetFont from 'subset-font';
import * as simpleIcons from 'simple-icons';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(AQUI, '..');
const ASSETS = path.join(RAIZ, 'assets');
const RAMO_SAIDA = 'https://raw.githubusercontent.com/MwEqr/MwEqr/output';

// Direção visual "claro de produto" (conneia-front): fundo quase branco azulado, um acento só.
const TEMAS = {
  claro: {
    pagina: '#FFFFFF', fundo: '#F6F7F9', superficie: '#EDEFF3', janela: '#FFFFFF',
    borda: '#D7DCE5', pontoJanela: '#C9D0DB',
    texto: '#091415', suave: '#30484A', acento: '#C11D17', acentoTexto: '#C11D17', sobreAcento: '#FFFFFF',
    ok: '#1A7F37', frio1: '#67A3E1', frio2: '#8997AB',
    brilhoFrio: 0.20, brilhoAcento: 0.08, grade: 0.85, fundoDesenho: 0.10,
    sombra: { cor: '#101828', opacidade: 0.10 },
  },
  escuro: {
    pagina: '#0D1117', fundo: '#091415', superficie: '#112527', janela: '#0C1C1E',
    borda: '#1B3D40', pontoJanela: '#2A5357',
    texto: '#F6F7F9', suave: '#C4C8CF', acento: '#C11D17', acentoTexto: '#EA5852', sobreAcento: '#FFFFFF',
    ok: '#3FB950', frio1: '#67A3E1', frio2: '#4E6B7F',
    brilhoFrio: 0.09, brilhoAcento: 0.07, grade: 0.7, fundoDesenho: 0.22,
    sombra: { cor: '#000000', opacidade: 0.45 },
  },
};

// ---------- fontes: medida exata e subconjunto embutido ----------

const arquivoFonte = (familia, peso) =>
  path.join(AQUI, 'node_modules/@fontsource', familia, 'files', `${familia}-latin-${peso}-normal.woff2`);
const FONTES = {
  sans: { 400: arquivoFonte('inter', 400), 500: arquivoFonte('inter', 500), 600: arquivoFonte('inter', 600), 700: arquivoFonte('inter', 700) },
  mono: { 400: arquivoFonte('jetbrains-mono', 400), 500: arquivoFonte('jetbrains-mono', 500) },
};
const NOME_FAMILIA = { sans: 'PerfilSans', mono: 'PerfilMono' };
const PILHA = {
  sans: '-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif',
  mono: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
};

const fontesAbertas = new Map();
function fonte(familia, peso) {
  const chave = `${familia}${peso}`;
  if (!fontesAbertas.has(chave)) fontesAbertas.set(chave, fontkit.openSync(FONTES[familia][peso]));
  return fontesAbertas.get(chave);
}

function largura(texto, { familia = 'sans', peso = 400, tam = 16, esp = 0 } = {}) {
  const f = fonte(familia, peso);
  return (f.layout(texto).advanceWidth * tam) / f.unitsPerEm + esp * texto.length;
}

function quebrarLinhas(texto, maximo, estilo) {
  const linhas = [];
  let atual = '';
  for (const palavra of texto.split(' ')) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (largura(tentativa, estilo) <= maximo) atual = tentativa;
    else {
      if (atual) linhas.push(atual);
      atual = palavra;
    }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

// Texto em XML com tudo que não é ASCII em entidade numérica: o arquivo vale em qualquer servidor.
function esc(texto) {
  return String(texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[^\x00-\x7F]/gu, (c) => `&#x${c.codePointAt(0).toString(16).toUpperCase()};`);
}

const num = (v) => Number(v.toFixed(2));

// ---------- contraste (WCAG) ----------

function luminancia(hex) {
  const n = parseInt(hex.slice(1), 16);
  const canal = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}
function contraste(a, b) {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}
function misturar(base, cor, alfa) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [b, c] = [p(base), p(cor)];
  return '#' + b.map((v, i) => Math.round(v * (1 - alfa) + c[i] * alfa).toString(16).padStart(2, '0')).join('');
}

const falhasContraste = [];
function exigirContraste(rotulo, cor, fundo, minimo = 4.5) {
  const valor = contraste(cor, fundo);
  if (valor < minimo) falhasContraste.push(`${rotulo}: ${valor.toFixed(2)}:1 (mínimo ${minimo}:1)`);
  return valor;
}

function conferirContrastes() {
  for (const [nome, t] of Object.entries(TEMAS)) {
    // pior caso: o texto em cima do ponto mais forte de cada brilho do fundo
    const fundos = {
      fundo: t.fundo,
      'fundo+brilho frio': misturar(t.fundo, t.frio1, t.brilhoFrio),
      'fundo+brilho acento': misturar(t.fundo, t.acento, t.brilhoAcento),
    };
    for (const [rotuloFundo, f] of Object.entries(fundos)) {
      exigirContraste(`${nome} texto/${rotuloFundo}`, t.texto, f);
      exigirContraste(`${nome} suave/${rotuloFundo}`, t.suave, f);
      exigirContraste(`${nome} acento/${rotuloFundo}`, t.acentoTexto, f);
    }
    exigirContraste(`${nome} texto/janela`, t.texto, t.janela);
    exigirContraste(`${nome} suave/janela`, t.suave, t.janela);
    exigirContraste(`${nome} acento/janela`, t.acentoTexto, t.janela);
    exigirContraste(`${nome} ok/janela`, t.ok, t.janela, 3);
    exigirContraste(`${nome} botão`, t.sobreAcento, t.acento);
    exigirContraste(`${nome} rótulo da stack/página`, t.suave, t.pagina);
    exigirContraste(`${nome} ícone da stack/ladrilho`, t.texto, t.superficie, 3);
    exigirContraste(`${nome} desenho do produto/ladrilho`, t.acentoTexto, misturar(t.fundo, t.acento, t.fundoDesenho), 3);
  }
}

// ---------- montagem de um SVG ----------

class Desenho {
  constructor(largura, altura, titulo) {
    this.largura = largura;
    this.altura = altura;
    this.titulo = titulo;
    this.usos = new Map();
    this.partes = [];
    this.defs = [];
    this.css = [];
  }

  marcar(texto, familia, peso) {
    const chave = `${familia}|${peso}`;
    if (!this.usos.has(chave)) this.usos.set(chave, new Set());
    for (const c of texto) this.usos.get(chave).add(c);
  }

  // texto simples ou com trechos coloridos: partes = [[texto, cor], ...]
  texto(conteudo, { x, y, familia = 'sans', peso = 400, tam = 16, cor, esp = 0, ancora = 'start', classe = '' }) {
    const trechos = Array.isArray(conteudo) ? conteudo : [[conteudo, cor]];
    for (const [t] of trechos) this.marcar(t, familia, peso);
    const attrs = [
      `x="${num(x)}"`, `y="${num(y)}"`,
      familia === 'mono' ? 'class="m' + (classe ? ` ${classe}` : '') + '"' : classe ? `class="${classe}"` : '',
      `font-size="${num(tam)}"`, `font-weight="${peso}"`,
      esp ? `letter-spacing="${num(esp)}"` : '',
      ancora !== 'start' ? `text-anchor="${ancora}"` : '',
      trechos.length === 1 ? `fill="${trechos[0][1]}"` : '',
    ].filter(Boolean).join(' ');
    const corpo = trechos.length === 1
      ? esc(trechos[0][0])
      : trechos.map(([t, c]) => `<tspan fill="${c}">${esc(t)}</tspan>`).join('');
    this.partes.push(`<text ${attrs}>${corpo}</text>`);
  }

  add(svg) { this.partes.push(svg); }
  def(svg) { this.defs.push(svg); }
  estilo(css) { this.css.push(css); }

  async montar() {
    return svgFinal(this, await estiloComFontes(this.usos, this.css), [
      this.defs.length ? `<defs>${this.defs.join('')}</defs>` : '',
      ...this.partes,
    ]);
  }
}

async function estiloComFontes(usos, cssExtra) {
  const faces = [];
  for (const [chave, letras] of usos) {
    const [familia, peso] = chave.split('|');
    const sub = await subsetFont(fs.readFileSync(FONTES[familia][peso]), [...letras].join('') + ' ', { targetFormat: 'woff2' });
    faces.push(`@font-face{font-family:"${NOME_FAMILIA[familia]}";font-weight:${peso};src:url(data:font/woff2;base64,${sub.toString('base64')}) format("woff2")}`);
  }
  return [
    ...faces,
    `text{font-family:"${NOME_FAMILIA.sans}",${PILHA.sans}}`,
    `.m{font-family:"${NOME_FAMILIA.mono}",${PILHA.mono}}`,
    ...new Set(cssExtra),
  ].join('');
}

function svgFinal(d, css, corpo) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${d.largura}" height="${d.altura}" viewBox="0 0 ${d.largura} ${d.altura}" role="img">`,
    `<title>${esc(d.titulo)}</title>`,
    `<style>${css}</style>`,
    ...corpo.filter(Boolean),
    '</svg>',
    '',
  ].join('\n');
}

// Um arquivo só com os dois temas, para a imagem de celular: o GitHub, com o tema da conta fixo,
// reescreve o "media" de toda fonte que cita prefers-color-scheme, então a versão de celular não
// pode citar o tema no README. Ela escolhe o tema por dentro. As definições ficam fora dos grupos
// escondidos, porque gradiente dentro de display:none deixa de pintar em alguns navegadores.
async function combinarTemas(claro, escuro) {
  const prefixar = (s) => s.replace(/id="([^"]+)"/g, 'id="e-$1"').replace(/url\(#([^)]+)\)/g, 'url(#e-$1)');
  const usos = new Map();
  for (const d of [claro, escuro]) {
    for (const [chave, letras] of d.usos) {
      if (!usos.has(chave)) usos.set(chave, new Set());
      for (const c of letras) usos.get(chave).add(c);
    }
  }
  const alternar = '.te{display:none}@media (prefers-color-scheme:dark){.tc{display:none}.te{display:inline}}';
  const css = await estiloComFontes(usos, [...claro.css, ...escuro.css, alternar]);
  return svgFinal(claro, css, [
    `<defs>${claro.defs.join('')}${prefixar(escuro.defs.join(''))}</defs>`,
    `<g class="tc">${claro.partes.join('\n')}</g>`,
    `<g class="te">${prefixar(escuro.partes.join('\n'))}</g>`,
  ]);
}

// ---------- peças comuns ----------

const MOVIMENTO = [
  '@keyframes piscar{0%,49%{opacity:1}50%,100%{opacity:0}}',
  '@keyframes pulso{from{transform:scale(1);opacity:.55}to{transform:scale(2.8);opacity:0}}',
  '.cursor{animation:piscar 1.1s steps(1) infinite}',
  '.pulso{transform-box:fill-box;transform-origin:center;animation:pulso 2s ease-out infinite}',
  '@media (prefers-reduced-motion:reduce){.cursor,.pulso{animation:none}.pulso{opacity:0}}',
].join('');

function fundoDeProduto(d, t, { largura: L, altura: A, raio, brilhos }) {
  d.def(`<clipPath id="recorte"><rect width="${L}" height="${A}" rx="${raio}"/></clipPath>`);
  d.def(`<pattern id="grade" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="${t.borda}" stroke-width="1"/></pattern>`);
  d.def(`<radialGradient id="esmaecer" cx="0.62" cy="0.28" r="0.72"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>`);
  d.def(`<mask id="mascaraGrade"><rect width="${L}" height="${A}" fill="url(#esmaecer)"/></mask>`);
  brilhos.forEach((b, i) => {
    d.def(`<radialGradient id="brilho${i}"><stop offset="0" stop-color="${b.cor}" stop-opacity="${b.alfa}"/><stop offset="1" stop-color="${b.cor}" stop-opacity="0"/></radialGradient>`);
  });
  d.add(`<rect width="${L}" height="${A}" rx="${raio}" fill="${t.fundo}"/>`);
  d.add(`<g clip-path="url(#recorte)">`);
  d.add(`<rect width="${L}" height="${A}" fill="url(#grade)" mask="url(#mascaraGrade)" opacity="${t.grade}"/>`);
  brilhos.forEach((b, i) => d.add(`<ellipse cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="url(#brilho${i})"/>`));
  d.add('</g>');
  d.add(`<rect x=".5" y=".5" width="${L - 1}" height="${A - 1}" rx="${raio - 0.5}" fill="none" stroke="${t.borda}"/>`);
}

function sombra(d, t) {
  d.def(`<filter id="sombra" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="${t.sombra.cor}" flood-opacity="${t.sombra.opacidade}"/></filter>`);
}

function seta(x, y, cor, tam = 14, espessura = 2) {
  const e = tam / 14;
  return `<path transform="translate(${num(x)} ${num(y)}) scale(${num(e)})" d="M1 7h11M8 3l4 4-4 4" fill="none" stroke="${cor}" stroke-width="${num(espessura / e)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function marcaOk(x, y, cor, tam = 16) {
  const e = tam / 16;
  return `<path transform="translate(${num(x)} ${num(y)}) scale(${num(e)})" d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="${cor}" stroke-width="${num(2.2 / e)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

// Janela de terminal com o portão de deploy (o que de fato roda antes de cada deploy da ConneIA).
function janelaDeploy(d, t, { x, y, largura: L, altura: A, tam, barra, passo }) {
  sombra(d, t);
  d.add(`<g filter="url(#sombra)"><rect x="${x}" y="${y}" width="${L}" height="${A}" rx="${num(tam * 0.95)}" fill="${t.janela}"/></g>`);
  d.add(`<rect x="${x + 0.5}" y="${y + 0.5}" width="${L - 1}" height="${A - 1}" rx="${num(tam * 0.95 - 0.5)}" fill="none" stroke="${t.borda}"/>`);
  const r = tam * 0.3;
  [0, 1, 2].forEach((i) => d.add(`<circle cx="${num(x + tam * 1.35 + i * tam * 1.1)}" cy="${num(y + barra / 2)}" r="${num(r)}" fill="${t.pontoJanela}"/>`));
  d.texto('deploy', { x: x + L / 2, y: y + barra / 2 + tam * 0.3, familia: 'mono', peso: 400, tam: tam * 0.86, cor: t.suave, ancora: 'middle' });
  d.add(`<path d="M${x} ${y + barra}H${x + L}" stroke="${t.borda}"/>`);

  const esq = x + tam * 1.6;
  const dir = x + L - tam * 1.6;
  let linha = y + barra + passo * 1.05;
  d.texto([['$', t.acentoTexto], [' npm run deploy', t.texto]], { x: esq, y: linha, familia: 'mono', peso: 500, tam });
  const itens = [['suíte', '17 mil+ testes'], ['lint', '0 erros'], ['saúde', 'no ar']];
  for (const [nome, valor] of itens) {
    linha += passo;
    d.add(marcaOk(esq - tam * 0.1, linha - tam * 0.92, t.ok, tam * 1.1));
    d.texto(nome, { x: esq + tam * 1.55, y: linha, familia: 'mono', peso: 400, tam, cor: t.texto });
    d.texto(valor, { x: dir, y: linha, familia: 'mono', peso: 400, tam, cor: t.suave, ancora: 'end' });
    if (valor === 'no ar') {
      const cx = dir - largura(valor, { familia: 'mono', tam }) - tam * 0.75;
      const cy = linha - tam * 0.33;
      d.add(`<circle class="pulso" cx="${num(cx)}" cy="${num(cy)}" r="${num(tam * 0.27)}" fill="${t.ok}"/>`);
      d.add(`<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(tam * 0.27)}" fill="${t.ok}"/>`);
    }
  }
  linha += passo * 1.15;
  d.texto([['$', t.acentoTexto]], { x: esq, y: linha, familia: 'mono', peso: 500, tam });
  const larguraCaractere = largura('$', { familia: 'mono', peso: 500, tam });
  d.add(`<rect class="cursor" x="${num(esq + larguraCaractere * 2)}" y="${num(linha - tam * 0.86)}" width="${num(larguraCaractere)}" height="${num(tam * 1.12)}" rx="1" fill="${t.texto}"/>`);
  d.estilo(MOVIMENTO);
}

// Botão "Ver portfólio" seguido do endereço, desenhado a partir de x e da linha de base.
function chamada(d, t, { x, topo, altura: A, tam }) {
  const rotulo = 'Ver portfólio';
  const larguraRotulo = largura(rotulo, { peso: 600, tam });
  const folga = A * 0.5;
  const setaTam = tam * 0.9;
  const larguraBotao = folga + larguraRotulo + tam * 0.6 + setaTam + folga * 0.85;
  d.add(`<rect x="${x}" y="${topo}" width="${num(larguraBotao)}" height="${A}" rx="${A / 2}" fill="${t.acento}"/>`);
  const base = topo + A / 2 + tam * 0.36;
  d.texto(rotulo, { x: x + folga, y: base, peso: 600, tam, cor: t.sobreAcento });
  d.add(seta(x + folga + larguraRotulo + tam * 0.6, topo + A / 2 - setaTam / 2, t.sobreAcento, setaTam, tam * 0.13));
  d.texto('yuri.conneia.com.br', { x: x + larguraBotao + tam * 1.1, y: base, peso: 500, tam: tam * 0.94, cor: t.suave });
  return x + larguraBotao + tam * 1.1 + largura('yuri.conneia.com.br', { peso: 500, tam: tam * 0.94 });
}

const conflitos = [];
function semColisao(rotulo, direitaDoTexto, limite) {
  if (direitaDoTexto > limite) conflitos.push(`${rotulo}: o texto vai até ${direitaDoTexto.toFixed(0)} e o limite é ${limite}`);
}

// ---------- banner ----------

const OLHO = 'DESENVOLVEDOR FULL STACK · BRASÍLIA';
const NOME = 'Yuri Rodrigues';

async function bannerPC(t) {
  const L = 1200, A = 420;
  const d = new Desenho(L, A, `${NOME}, desenvolvedor full stack`);
  fundoDeProduto(d, t, {
    largura: L, altura: A, raio: 20,
    brilhos: [
      { cx: 150, cy: -40, rx: 560, ry: 300, cor: t.frio1, alfa: t.brilhoFrio },
      { cx: 1060, cy: -60, rx: 520, ry: 300, cor: t.frio2, alfa: t.brilhoFrio },
      { cx: 880, cy: 40, rx: 380, ry: 220, cor: t.acento, alfa: t.brilhoAcento },
    ],
  });
  const x = 72;
  const janelaX = 776;
  d.texto(OLHO, { x, y: 122, peso: 600, tam: 15, esp: 2.4, cor: t.acentoTexto });
  d.texto(NOME, { x, y: 204, peso: 700, tam: 80, esp: -1.6, cor: t.texto });
  semColisao('banner PC: nome', x + largura(NOME, { peso: 700, tam: 80, esp: -1.6 }), janelaX - 28);
  const linhas = ['Produto inteiro, do banco ao deploy.', 'Construo sozinho, com IA, e mantenho no ar.'];
  linhas.forEach((l, i) => {
    d.texto(l, { x, y: 260 + i * 36, peso: 400, tam: 26, cor: t.suave });
    semColisao(`banner PC: linha ${i + 1}`, x + largura(l, { tam: 26 }), janelaX - 28);
  });
  const fimChamada = chamada(d, t, { x, topo: 330, altura: 44, tam: 16 });
  semColisao('banner PC: chamada', fimChamada, janelaX - 28);
  janelaDeploy(d, t, { x: janelaX, y: 84, largura: 352, altura: 252, tam: 15, barra: 40, passo: 36 });
  return d.montar();
}

function bannerCelular(t) {
  const L = 720, A = 960;
  const d = new Desenho(L, A, `${NOME}, desenvolvedor full stack`);
  fundoDeProduto(d, t, {
    largura: L, altura: A, raio: 28,
    brilhos: [
      { cx: 80, cy: -60, rx: 520, ry: 360, cor: t.frio1, alfa: t.brilhoFrio },
      { cx: 700, cy: -40, rx: 460, ry: 340, cor: t.frio2, alfa: t.brilhoFrio },
      { cx: 560, cy: 520, rx: 420, ry: 300, cor: t.acento, alfa: t.brilhoAcento },
    ],
  });
  const x = 52;
  const limite = L - 52;
  const olho = { peso: 600, tam: 21, esp: 2.8 };
  d.texto(OLHO, { x, y: 108, ...olho, cor: t.acentoTexto });
  semColisao('banner celular: olho', x + largura(OLHO, olho), limite);
  d.texto(NOME, { x, y: 190, peso: 700, tam: 76, esp: -1.5, cor: t.texto });
  semColisao('banner celular: nome', x + largura(NOME, { peso: 700, tam: 76, esp: -1.5 }), limite);
  // quebra escolhida à mão, por frase, para não sobrar palavra sozinha na última linha
  const linhas = ['Produto inteiro, do banco ao deploy.', 'Construo sozinho, com IA,', 'e mantenho no ar.'];
  linhas.forEach((l, i) => {
    d.texto(l, { x, y: 252 + i * 46, peso: 400, tam: 33, cor: t.suave });
    semColisao(`banner celular: linha ${i + 1}`, x + largura(l, { tam: 33 }), limite);
  });
  const topoChamada = 252 + (linhas.length - 1) * 46 + 44;
  const fimChamada = chamada(d, t, { x, topo: topoChamada, altura: 60, tam: 23 });
  semColisao('banner celular: chamada', fimChamada, limite);
  const topoJanela = topoChamada + 60 + 52;
  janelaDeploy(d, t, { x, y: topoJanela, largura: L - 2 * x, altura: A - topoJanela - 52, tam: 25, barra: 62, passo: 58 });
  return d;
}

// ---------- cartões dos produtos ----------

function desenhoLucide(nome) {
  const svg = fs.readFileSync(path.join(AQUI, 'node_modules/lucide-static/icons', `${nome}.svg`), 'utf8');
  return svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>[\s\S]*$/, '').replace(/\s+/g, ' ').trim();
}

const PRODUTOS = [
  {
    id: 'digifood', nome: 'DigiFood', olho: 'Gestão para restaurantes', desenho: 'utensils',
    texto: 'Delivery próprio sem comissão, PDV e salão, pedidos e estoque num sistema só.',
    site: 'digifood.com.br',
  },
  {
    id: 'conneia', nome: 'ConneIA', olho: 'Atendimento com IA', desenho: 'message-circle-more',
    texto: 'Atende no WhatsApp 24 horas com IA, organiza as conversas num CRM e marca horário na agenda.',
    site: 'conneia.com.br',
  },
  {
    id: 'encrypthost', nome: 'EncryptHost', olho: 'Software sob medida', desenho: 'server',
    texto: 'Sites, lojas e sistemas sob medida, com a infraestrutura embaixo e suporte depois que entra no ar.',
    site: 'encrypthost.com.br',
  },
];

async function cartaoProduto(p, t) {
  const L = 272, A = 316;
  const d = new Desenho(L, A, `${p.nome}: ${p.texto}`);
  const cx = 8, cy = 8, cl = 256, ca = 300, raio = 16;
  d.def(`<clipPath id="recorte"><rect x="${cx}" y="${cy}" width="${cl}" height="${ca}" rx="${raio}"/></clipPath>`);
  d.def(`<radialGradient id="brilho"><stop offset="0" stop-color="${t.frio1}" stop-opacity="${num(t.brilhoFrio * 0.7)}"/><stop offset="1" stop-color="${t.frio1}" stop-opacity="0"/></radialGradient>`);
  d.add(`<rect x="${cx}" y="${cy}" width="${cl}" height="${ca}" rx="${raio}" fill="${t.fundo}"/>`);
  d.add(`<g clip-path="url(#recorte)"><ellipse cx="40" cy="20" rx="240" ry="150" fill="url(#brilho)"/></g>`);
  d.add(`<rect x="${cx + 0.5}" y="${cy + 0.5}" width="${cl - 1}" height="${ca - 1}" rx="${raio - 0.5}" fill="none" stroke="${t.borda}"/>`);

  const x = 32;
  d.add(`<rect x="${x}" y="32" width="48" height="48" rx="12" fill="${t.acento}" fill-opacity="${t.fundoDesenho}"/>`);
  d.add(`<g transform="translate(${x + 12} 44)" fill="none" stroke="${t.acentoTexto}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${desenhoLucide(p.desenho)}</g>`);

  const olho = { peso: 600, tam: 11, esp: 1.3 };
  const textoOlho = p.olho.toUpperCase();
  d.texto(textoOlho, { x, y: 114, ...olho, cor: t.acentoTexto });
  semColisao(`cartão ${p.id}: olho`, x + largura(textoOlho, olho), cx + cl - 24);
  d.texto(p.nome, { x, y: 145, peso: 700, tam: 24, esp: -0.4, cor: t.texto });

  const estilo = { tam: 14 };
  const linhas = quebrarLinhas(p.texto, cl - 2 * (x - cx), estilo);
  if (linhas.length > 4) conflitos.push(`cartão ${p.id}: descrição com ${linhas.length} linhas (máximo 4)`);
  linhas.forEach((l, i) => d.texto(l, { x, y: 176 + i * 21, tam: 14, cor: t.suave }));

  d.add(`<path d="M${cx + 24} 258H${cx + cl - 24}" stroke="${t.borda}"/>`);
  d.texto(p.site, { x, y: 287, peso: 600, tam: 13, cor: t.texto });
  d.add(seta(x + largura(p.site, { peso: 600, tam: 13 }) + 8, 276, t.acentoTexto, 13, 1.8));
  return d.montar();
}

// ---------- ícones da stack ----------

function iconeSimple(slug) {
  const chave = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
  const icone = simpleIcons[chave];
  if (!icone) throw new Error(`o Simple Icons não tem ${slug}`);
  return { tipo: 'preenchido', path: icone.path };
}

const STACK = [
  ['Linguagens', [['JavaScript', iconeSimple('javascript')], ['TypeScript', iconeSimple('typescript')], ['PHP', iconeSimple('php')], ['Lua', iconeSimple('lua')]]],
  ['Back-end e dados', [['Node.js', iconeSimple('nodedotjs')], ['Express', iconeSimple('express')], ['MariaDB', iconeSimple('mariadb')], ['SQLite', iconeSimple('sqlite')]]],
  ['Apps e vídeo', [['Electron', iconeSimple('electron')], ['Tauri', iconeSimple('tauri')], ['Remotion', { tipo: 'traco', svg: desenhoLucide('clapperboard') }], ['FFmpeg', iconeSimple('ffmpeg')]]],
  ['Infraestrutura', [['Linux', iconeSimple('linux')], ['Nginx', iconeSimple('nginx')], ['PM2', iconeSimple('pm2')], ['Cloudflare', iconeSimple('cloudflare')]]],
  ['IA no produto', [['Claude', iconeSimple('claude')], ['Gemini', iconeSimple('googlegemini')]]],
];

const slug = (nome) => nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Computador: 88 px de largura. Celular: 64 px, para caberem 4 por linha até em tela de 360 px.
const LADRILHO = {
  pc: { L: 88, A: 96, lado: 56, topo: 4, icone: 26, rotulo: 12, base: 83, raio: 14 },
  celular: { L: 64, A: 76, lado: 44, topo: 3, icone: 21, rotulo: 11, base: 66, raio: 11 },
};

function ladrilho(nome, icone, t, formato) {
  const m = LADRILHO[formato];
  const d = new Desenho(m.L, m.A, nome);
  const x = (m.L - m.lado) / 2;
  d.add(`<rect x="${x + 0.5}" y="${m.topo + 0.5}" width="${m.lado - 1}" height="${m.lado - 1}" rx="${m.raio}" fill="${t.superficie}" stroke="${t.borda}"/>`);
  const deslocamento = `translate(${num(x + (m.lado - m.icone) / 2)} ${num(m.topo + (m.lado - m.icone) / 2)}) scale(${num(m.icone / 24)})`;
  if (icone.tipo === 'preenchido') {
    d.add(`<path transform="${deslocamento}" d="${icone.path}" fill="${t.texto}"/>`);
  } else {
    d.add(`<g transform="${deslocamento}" fill="none" stroke="${t.texto}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icone.svg}</g>`);
  }
  const estilo = { peso: 500, tam: m.rotulo };
  d.texto(nome, { x: m.L / 2, y: m.base, ...estilo, cor: t.suave, ancora: 'middle' });
  if (largura(nome, estilo) > m.L - 4) conflitos.push(`ícone ${nome} (${formato}): rótulo largo demais`);
  return d;
}

// ---------- fonte do cartão de atividade (usada pela Action) ----------

const LETRAS_ATIVIDADE = [...new Set(
  Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ·–'
)].join('');

async function fonteAtividade() {
  const saida = { familia: NOME_FAMILIA.sans, pilha: PILHA.sans, unidadesPorEm: 0, pesos: {} };
  for (const peso of [400, 600, 700]) {
    const f = fonte('sans', peso);
    saida.unidadesPorEm = f.unitsPerEm;
    const avancos = {};
    for (const c of LETRAS_ATIVIDADE) avancos[c] = f.layout(c).advanceWidth;
    const woff2 = await subsetFont(fs.readFileSync(FONTES.sans[peso]), LETRAS_ATIVIDADE, { targetFormat: 'woff2' });
    saida.pesos[peso] = { woff2: woff2.toString('base64'), avancos };
  }
  return JSON.stringify(saida);
}

// ---------- README ----------

function imagemTemaCelular({ base, alt, largura: L = '100%', pasta = 'assets', celular = true, url = null }) {
  const caminho = (nome) => (url ? `${url}/${nome}` : `${pasta}/${nome}`);
  const fontes = [];
  // a versão de celular escolhe o tema por dentro (ver combinarTemas) e vem antes das outras
  if (celular) fontes.push(`<source media="(max-width: 540px)" srcset="${caminho(`${base}-celular.svg`)}">`);
  fontes.push(`<source media="(prefers-color-scheme: dark)" srcset="${caminho(`${base}-escuro.svg`)}">`);
  return `<picture>${fontes.join('')}<img src="${caminho(`${base}-claro.svg`)}" alt="${alt}"${L ? ` width="${L}"` : ''}></picture>`;
}

function readme() {
  const cartoes = PRODUTOS.map((p) =>
    `<a href="https://${p.site}">${imagemTemaCelular({ base: p.id, pasta: 'assets/produtos', celular: false, largura: 272, alt: `${p.nome}: ${p.texto}` })}</a>`
  ).join('\n');

  const stack = STACK.map(([grupo, itens]) => {
    // sem largura fixa: cada versão (88 px no computador, 64 px no celular) aparece no próprio tamanho
    const icones = itens.map(([nome]) =>
      imagemTemaCelular({ base: slug(nome), pasta: 'assets/stack', largura: null, alt: nome })
    ).join('\n');
    return `<p align="center">\n<sub><b>${grupo.toUpperCase()}</b></sub>\n<br>\n${icones}\n</p>`;
  }).join('\n\n');

  return `<a href="https://yuri.conneia.com.br">${imagemTemaCelular({ base: 'banner', alt: 'Yuri Rodrigues, desenvolvedor full stack em Brasília: produto inteiro, do banco ao deploy.' })}</a>

Sou CTO da [EncryptHost](https://encrypthost.com.br) e construo produto inteiro, sozinho e com IA: desenho a tela, escrevo o back-end, modelo o banco, cuido do servidor e testo de ponta a ponta antes de cada deploy. Os três produtos abaixo estão no ar e atendem clientes de verdade.

### Produtos que eu construo e mantenho no ar

<p align="center">
${cartoes}
</p>

### Como eu trabalho

1. **Produto inteiro, sem fila entre equipes.** Front, back-end, banco, servidor e deploy saem da mesma mão.
2. **Nada sobe sem teste.** A suíte da ConneIA passa de 17 mil testes, e o deploy só acontece com ela e o lint verdes.
3. **IA dentro do produto.** Claude e Gemini atendem clientes no WhatsApp e ajudam na operação da ConneIA. No dia a dia, a IA também me ajuda a construir mais rápido, sem abrir mão de teste e revisão.

### Stack

${stack}

### Atividade

<p align="center">
${imagemTemaCelular({ base: 'atividade', url: RAMO_SAIDA, alt: 'Atividade no GitHub: contribuições no último ano, dias com contribuição e sequências.' })}
</p>

<p align="center">
${imagemTemaCelular({ base: 'cobrinha', url: RAMO_SAIDA, celular: false, alt: 'Cobrinha percorrendo o gráfico de contribuições do último ano.' })}
</p>

<p align="center"><sub>A cobrinha e os números de atividade se refazem sozinhos todo dia, a partir do gráfico público de contribuições.</sub></p>
`;
}

// ---------- execução ----------

async function gravar(relativo, conteudo) {
  const destino = path.join(RAIZ, relativo);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, await conteudo);
  return destino;
}

conferirContrastes();
const gravados = [];
for (const [nomeTema, t] of Object.entries(TEMAS)) {
  gravados.push(await gravar(`assets/banner-${nomeTema}.svg`, bannerPC(t)));
  for (const p of PRODUTOS) gravados.push(await gravar(`assets/produtos/${p.id}-${nomeTema}.svg`, cartaoProduto(p, t)));
  for (const [, itens] of STACK) {
    for (const [nome, icone] of itens) gravados.push(await gravar(`assets/stack/${slug(nome)}-${nomeTema}.svg`, ladrilho(nome, icone, t, 'pc').montar()));
  }
}
gravados.push(await gravar('assets/banner-celular.svg', combinarTemas(bannerCelular(TEMAS.claro), bannerCelular(TEMAS.escuro))));
for (const [, itens] of STACK) {
  for (const [nome, icone] of itens) {
    const arquivo = `assets/stack/${slug(nome)}-celular.svg`;
    gravados.push(await gravar(arquivo, combinarTemas(ladrilho(nome, icone, TEMAS.claro, 'celular'), ladrilho(nome, icone, TEMAS.escuro, 'celular'))));
  }
}
gravados.push(await gravar('.github/scripts/fonte-atividade.json', fonteAtividade()));
gravados.push(await gravar('README.md', readme()));

for (const arquivo of gravados) {
  const kb = (fs.statSync(arquivo).size / 1024).toFixed(1);
  console.log(`${kb.padStart(7)} KB  ${path.relative(RAIZ, arquivo)}`);
}
const problemas = [...falhasContraste.map((f) => `contraste ${f}`), ...conflitos];
if (problemas.length) {
  console.error(`\n${problemas.length} problema(s):\n- ${problemas.join('\n- ')}`);
  process.exit(1);
}
console.log(`\n${gravados.length} arquivos, contraste e espaço conferidos.`);
