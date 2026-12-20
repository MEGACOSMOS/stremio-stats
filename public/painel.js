// O painel: entrar na conta do Stremio ou do Nuvio, ler a biblioteca, ir
// buscar os detalhes de cada filme ao Cinemeta e desenhar as estatísticas.

import { lerBiblioteca, juntarContas, acertarVezes, resumoCompleto, maisRecente, maisAntigo, resumirMeta, partes, horasDe } from '/estatisticas.js';
import { textos, linguaDe, LINGUAS } from '/textos.js';
import * as nuvio from '/nuvio.js';

const $ = (s) => document.querySelector(s);
const FUSO = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon';
const API = 'https://api.strem.io/api/';
const LINK = 'https://link.stremio.com/api/v2/';
const CINEMETA = 'https://v3-cinemeta.strem.io/meta/movie/';
const CHAVE_SESSAO = 'mv-sessao'; // a do Stremio
const CHAVE_NUVIO = 'mv-sessao-nuvio';
const CHAVE_VISTA = 'mv-vista'; // com as duas contas: 'juntos', 'stremio' ou 'nuvio'
const CHAVE_REVISOES = 'mv-revisoes'; // false: não contar revistos (pelo tempo a dar)
const CHAVE_METAS = 'mv-metas-v1';
const CHAVE_LINGUA = 'mv-lingua';

const guardado = {
  ler(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  escrever(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço ou bloqueado */ } },
  apagar(k) { try { localStorage.removeItem(k); } catch { /* idem */ } },
};

// Contar os filmes revistos pelo tempo a dar (o Stremio só regista cada filme
// uma vez, por isso é uma estimativa). Vai também no link da extensão.
let contarRevisoes = guardado.ler(CHAVE_REVISOES) !== false;

const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const duracao = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min` : `${min} min`);
const semAcentos = (x) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// /<cfg>/configure é o que o Stremio abre no botão "Configurar" da extensão.
const caminho = location.pathname.split('/').filter(Boolean);
const eDemo = (x) => /^demo(-[a-z]{2})?$/.test(x || '');
const cfgDoStremio = caminho.length === 2 && caminho[1] === 'configure' && !eDemo(caminho[0]) ? caminho[0] : null;
const parametros = new URLSearchParams(location.search);
const pedeExemplo = eDemo(caminho[0]) || parametros.has('exemplo');

// ——— Língua ———

const linguaEscolhida = parametros.get('lang') || guardado.ler(CHAVE_LINGUA);
// base: as frases na língua escolhida; t: as frases para a conta aberta.
let base = textos(linguaDe(linguaEscolhida, navigator.languages || [], navigator.language));
let t = base;

// O Nuvio e o Stremio dizem-se da mesma maneira em todas as línguas do site
// (acabam ambos em "-io": "do Stremio" / "do Nuvio", "Stremio’ya" / "Nuvio’ya"),
// por isso estas frases servem para o Nuvio trocando só o nome. A exceção é o
// polaco "ze Stremio", que com o Nuvio é "z Nuvio".
const COM_O_NOME = ['entrar_link', 'campo_email', 'passo1', 'a_ler', 'sem_filmes', 'sub_tempo', 'sem_data_aviso',
  'abrir_stremio', 'continuar_stremio', 'rodape', 'erro_ligacao', 'erro_recarregar', 'erro_sessao', 'csv_ficheiro',
  'juntar_conta'];
const comNomeNuvio = (x) => (typeof x === 'function'
  ? (...a) => comNomeNuvio(x(...a))
  : String(x).replace(/\bze Stremio/g, 'z Nuvio').replace(/Stremio/g, 'Nuvio').replace(/stremio/g, 'nuvio'));
const doNuvio = new WeakMap();
function textosDe(conta) {
  if (conta !== 'nuvio') return base;
  if (!doNuvio.has(base)) {
    doNuvio.set(base, {
      ...base,
      ...Object.fromEntries(COM_O_NOME.map((k) => [k, comNomeNuvio(base[k])])),
      erro_senha: base.erro_senha_nuvio, // o Nuvio só tem email e palavra-passe
    });
  }
  return doNuvio.get(base);
}

const seletor = $('#lingua');
seletor.innerHTML = Object.entries(LINGUAS).map(([codigo, nome]) => `<option value="${codigo}" lang="${codigo}">${nome}</option>`).join('');

let ultimoErro = null;
let ultimoDesenho = null;

// data-app="stremio" ou "nuvio" fixa a conta de um texto; os outros seguem a conta aberta.
function aplicarTextos() {
  t = textosDe(contaAberta());
  document.documentElement.lang = t.local;
  document.title = t.titulo;
  document.querySelector('meta[name="description"]').content = t.descricao_pagina;
  seletor.value = t.lingua;
  for (const el of document.querySelectorAll('[data-t]')) {
    const chave = el.dataset.t;
    const tx = el.dataset.app ? textosDe(el.dataset.app) : t;
    if (chave.endsWith('_html')) el.innerHTML = tx[chave];
    else el.textContent = tx[chave];
  }
  for (const el of document.querySelectorAll('[data-t-ph]')) el.placeholder = t[el.dataset.tPh];
  for (const el of document.querySelectorAll('[data-t-aria]')) el.setAttribute('aria-label', t[el.dataset.tAria]);
  if (ultimoErro) erroEntrada(...ultimoErro);
  if (ultimoErroPerfil) erroPerfil(ultimoErroPerfil);
}

seletor.addEventListener('change', () => {
  if (janelaFilmes.open) fecharPagina();
  base = textos(seletor.value);
  guardado.escrever(CHAVE_LINGUA, base.lingua);
  aplicarTextos();
  if (ultimoDesenho) desenhar(...ultimoDesenho);
});

// ——— Vistas ———

// As contas deste navegador: a do Stremio ({ authKey, nome }) e a do Nuvio
// ({ conta: 'nuvio', acesso, renovar, expira, perfil, nome, perfis }). Pode
// haver as duas, e então o painel junta-as (ou mostra só uma, à escolha).
const contas = { stremio: null, nuvio: null };
function guardarContas() {
  if (contas.stremio) guardado.escrever(CHAVE_SESSAO, contas.stremio);
  else guardado.apagar(CHAVE_SESSAO);
  if (contas.nuvio) guardado.escrever(CHAVE_NUVIO, contas.nuvio);
  else guardado.apagar(CHAVE_NUVIO);
}

// modo: null (por entrar), 'conta' (Stremio), 'nuvio', 'juntos' (Stremio e
// Nuvio), 'stremio' (aberto a partir da extensão) ou 'demo'.
let estado = { modo: null, cfg: null };
const contaAberta = () => (estado.modo === 'nuvio' ? 'nuvio' : 'stremio');
const leStremio = () => estado.modo === 'conta' || estado.modo === 'juntos';
const leNuvio = () => estado.modo === 'nuvio' || estado.modo === 'juntos';
const temConta = () => !!(contas.stremio || contas.nuvio);
const VISTA_DO_MODO = { conta: 'stremio', nuvio: 'nuvio', juntos: 'juntos' };

// O modo das contas guardadas: com as duas, a vista escolhida da última vez.
function modoDasContas() {
  if (contas.stremio && contas.nuvio) {
    const v = guardado.ler(CHAVE_VISTA);
    return v === 'stremio' ? 'conta' : v === 'nuvio' ? 'nuvio' : 'juntos';
  }
  return contas.nuvio ? 'nuvio' : contas.stremio ? 'conta' : null;
}

function mostrar(vista) {
  for (const v of ['entrada', 'carregar', 'painel']) $(`#vista-${v}`).hidden = v !== vista;
  const noPainel = vista === 'painel';
  // A extensão lê a biblioteca do Stremio; só com o Nuvio fica só o painel.
  $('#instalar').hidden = !noPainel || estado.modo === 'nuvio';
  $('#trocar-perfil').hidden = !noPainel || !leNuvio() || !(contas.nuvio?.perfis > 1);
  $('#sair').hidden = !noPainel || estado.modo === 'demo';
  // Com as duas contas, escolher o que ver; com uma, juntar a outra.
  const duas = !!(contas.stremio && contas.nuvio);
  $('#contas').hidden = !noPainel || !VISTA_DO_MODO[estado.modo];
  $('#vista-contas').hidden = !duas;
  $('#juntar').hidden = duas;
  $('#juntar').dataset.app = contas.stremio ? 'nuvio' : 'stremio';
  for (const b of document.querySelectorAll('[data-vista]')) {
    b.setAttribute('aria-pressed', String(b.dataset.vista === VISTA_DO_MODO[estado.modo]));
  }
  if (vista === 'entrada') {
    $('#caixa-entrar').hidden = false;
    $('#caixa-codigo').hidden = true;
    $('#caixa-perfil').hidden = true;
    // Já com uma conta: entrar na outra (para as juntar), ou voltar ao painel.
    $('#entrar-link').hidden = !!contas.stremio;
    $('#entrar-nuvio').hidden = !!contas.nuvio;
    $('#ver-exemplo').hidden = temConta();
    $('#voltar-painel').hidden = !temConta();
    $('#form-login .servico').hidden = temConta();
    if (temConta()) escolherServico(contas.stremio ? 'nuvio' : 'stremio');
    ultimoDesenho = null;
  }
  aplicarTextos();
  window.scrollTo(0, 0);
}

// Guarda a chave do erro (e a conta) para o voltar a escrever se a língua mudar.
function erroEntrada(chave, conta = contaAberta()) {
  ultimoErro = chave ? [chave, conta] : null;
  const el = $('#erro-entrada');
  el.textContent = chave ? textosDe(conta)[chave] : '';
  el.hidden = !chave;
}

function progresso(fracao, texto, detalhe) {
  if (texto) $('#carregar-texto').textContent = texto;
  $('#carregar-detalhe').innerHTML = detalhe ? esc(detalhe) : '&nbsp;';
  $('#progresso > div').style.width = `${Math.round(fracao * 100)}%`;
  $('#progresso').setAttribute('aria-valuenow', String(Math.round(fracao * 100)));
}

// ——— Stremio ———

async function stremio(metodo, corpo) {
  const r = await fetch(API + metodo, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  const j = await r.json();
  if (j.error) {
    const e = new Error(j.error.message);
    e.doStremio = true;
    throw e;
  }
  return j.result;
}

let cancelarLink = null;

// O código a confirmar na página do Stremio ou do Nuvio.
function mostrarCodigo(codigo, link, conta) {
  $('#codigo').textContent = codigo;
  $('#abrir-link').href = link;
  $('#passo1').dataset.app = conta;
  $('#passo1').textContent = textosDe(conta).passo1;
  $('#caixa-entrar').hidden = true;
  $('#caixa-codigo').hidden = false;
  $('#abrir-link').focus();
}

async function entrarComLink() {
  erroEntrada(null);
  const botao = $('#entrar-link');
  botao.disabled = true;
  let codigo;
  try {
    const r = await fetch(`${LINK}create?type=Create`).then((x) => x.json());
    codigo = r.result;
    if (!codigo?.code) throw new Error('sem código');
  } catch {
    erroEntrada('erro_ligacao');
    return;
  } finally {
    botao.disabled = false;
  }
  mostrarCodigo(codigo.code, codigo.link, 'stremio');

  let cancelado = false;
  cancelarLink = () => { cancelado = true; };
  const limite = Date.now() + 5 * 60 * 1000;
  while (!cancelado && Date.now() < limite) {
    await esperar(2500);
    if (cancelado) return;
    try {
      const r = await fetch(`${LINK}read?type=Read&code=${encodeURIComponent(codigo.code)}`).then((x) => x.json());
      // Enquanto ninguém confirma, o Stremio responde com um erro; é só esperar.
      if (r.result?.authKey) return entrou(r.result.authKey);
    } catch { /* tenta outra vez daqui a pouco */ }
  }
  if (!cancelado) {
    mostrar('entrada');
    erroEntrada('erro_codigo');
  }
}

// Para onde vão o email e a palavra-passe: o Stremio ou o Nuvio.
let servicoDaSenha = 'stremio';
function escolherServico(servico) {
  servicoDaSenha = servico;
  for (const o of document.querySelectorAll('[data-servico]')) o.setAttribute('aria-pressed', String(o.dataset.servico === servico));
  $('#rotulo-email').dataset.app = servico;
  $('#rotulo-email').textContent = textosDe(servico).campo_email;
}
for (const b of document.querySelectorAll('[data-servico]')) {
  b.addEventListener('click', () => {
    escolherServico(b.dataset.servico);
    erroEntrada(null);
  });
}

async function entrarComPalavraPasse(evento) {
  evento.preventDefault();
  if (servicoDaSenha === 'nuvio') return entrarNoNuvioComSenha(evento.target);
  erroEntrada(null);
  const form = evento.target;
  const botao = form.querySelector('button[type="submit"]');
  botao.disabled = true;
  try {
    const r = await stremio('login', {
      type: 'Login', email: form.email.value.trim(), password: form.password.value, facebook: false,
    });
    form.reset();
    await entrou(r.authKey, r.user);
  } catch (e) {
    erroEntrada(e.doStremio ? 'erro_senha' : 'erro_ligacao');
  } finally {
    botao.disabled = false;
  }
}

async function entrou(authKey, utilizador) {
  if (!utilizador) {
    try { utilizador = await stremio('getUser', { type: 'GetUser', authKey }); } catch { /* o nome é só simpatia */ }
  }
  const nome = (utilizador?.fullname || '').trim().split(/\s+/)[0] || '';
  contas.stremio = { authKey, nome };
  guardado.apagar(CHAVE_VISTA); // com uma conta acabada de juntar, mostra as duas
  guardarContas();
  if (location.pathname !== '/' || location.search) history.replaceState(null, '', '/');
  await carregarContas();
}

// O último histórico lido de cada conta, para trocar de vista sem o ler outra vez.
let leituras = {};

// Lê o histórico das contas deste navegador (as que a vista mostra) e desenha.
// daMemoria: usa o que já foi lido (ao trocar de vista).
async function carregarContas(daMemoria = false) {
  estado = { modo: modoDasContas(), cfg: null };
  if (!daMemoria) leituras = {};
  if (!estado.modo) {
    mostrar('entrada');
    return;
  }
  if (leNuvio() && contas.nuvio.perfil == null) {
    await escolherPerfil();
    return;
  }
  mostrar('carregar');
  progresso(0.02, t.a_ler);
  if (leStremio() && !leituras.stremio) {
    progresso(0.02, textosDe('stremio').a_ler);
    try {
      leituras.stremio = lerBiblioteca(await stremio('datastoreGet', { authKey: contas.stremio.authKey, collection: 'libraryItem', ids: [], all: true }));
    } catch (e) {
      falhaStremio(e);
      return;
    }
  }
  if (leNuvio() && !leituras.nuvio) {
    progresso(0.02, textosDe('nuvio').a_ler);
    try {
      leituras.nuvio = lerBiblioteca(nuvio.bibliotecaDoNuvio(await comNuvio((acesso) => nuvio.historico(acesso, contas.nuvio.perfil))));
    } catch (e) {
      falhaNuvio(e);
      return;
    }
  }
  await construir(estado.modo === 'juntos' ? juntarContas(leituras) : leituras[contaAberta()]);
}

// Sessão do Stremio recusada: sai dela (a do Nuvio, se houver, fica). Outros erros: pede para recarregar.
function falhaStremio(e) {
  if (e.doStremio) {
    contas.stremio = null;
    guardarContas();
  }
  estado = { modo: null, cfg: null };
  mostrar('entrada');
  erroEntrada(e.doStremio ? 'erro_sessao' : 'erro_recarregar', 'stremio');
}

// A biblioteca vem do servidor da extensão (exemplo, ou aberto a partir do Stremio).
async function carregarDoServidor(cfg) {
  mostrar('carregar');
  progresso(0.02, eDemo(cfg) ? t.a_preparar : t.a_ler);
  try {
    const r = await fetch(`/${encodeURIComponent(cfg)}/biblioteca.json`);
    if (!r.ok) throw Object.assign(new Error(String(r.status)), { estado: r.status });
    const { itens, lingua, revisoes } = await r.json();
    // Aberto a partir do Stremio sem escolha neste navegador: a opção da extensão.
    if (revisoes === false && guardado.ler(CHAVE_REVISOES) == null) contarRevisoes = false;
    // Aberto a partir do Stremio sem língua escolhida neste navegador: a da extensão.
    if (lingua && !linguaEscolhida && !eDemo(cfg) && lingua !== t.lingua) {
      base = textos(lingua);
      aplicarTextos();
    }
    await construir(lerBiblioteca(itens));
  } catch (e) {
    estado = { modo: null, cfg: null };
    history.replaceState(null, '', '/');
    mostrar('entrada');
    erroEntrada(e.estado === 401 || e.estado === 404 ? 'erro_link' : 'erro_historico');
  }
}

// ——— Nuvio ———
//
// A sessão fica neste navegador (contas.nuvio). A chave de acesso dura pouco;
// quando acaba, troca-se a de renovar por um par novo.

let renovacao = null;
async function acessoNuvio(forcar = false) {
  const s = contas.nuvio;
  if (forcar || Date.now() > s.expira - 60 * 1000) {
    renovacao ??= nuvio.renovarSessao(s.renovar)
      .then((nova) => {
        Object.assign(s, nova);
        if (contas.nuvio === s) guardarContas();
      })
      .catch((e) => { throw Object.assign(e, { sessaoAcabou: !!e.doNuvio }); })
      .finally(() => { renovacao = null; });
    await renovacao;
  }
  return s.acesso;
}

// Um pedido ao Nuvio; se a chave de acesso já não servir, renova e tenta outra vez.
async function comNuvio(fazer) {
  try {
    return await fazer(await acessoNuvio());
  } catch (e) {
    if (e.estado !== 401 || e.sessaoAcabou) throw e;
    return fazer(await acessoNuvio(true));
  }
}

// Sessão terminada (ou recusada): sai dela (a do Stremio, se houver, fica) e
// volta à entrada. Outros erros: pede para recarregar.
function falhaNuvio(e) {
  const acabou = e?.sessaoAcabou || e?.estado === 401 || e?.estado === 403;
  if (acabou) {
    contas.nuvio = null;
    guardarContas();
  }
  estado = { modo: null, cfg: null };
  mostrar('entrada');
  erroEntrada(acabou ? 'erro_sessao' : 'erro_recarregar', 'nuvio');
}

async function entrarNoNuvio() {
  erroEntrada(null);
  const botao = $('#entrar-nuvio');
  botao.disabled = true;
  let pedido;
  try {
    pedido = await nuvio.pedirCodigo(t.titulo);
  } catch {
    erroEntrada('erro_ligacao', 'nuvio');
    return;
  } finally {
    botao.disabled = false;
  }
  mostrarCodigo(pedido.codigo, pedido.link, 'nuvio');

  let cancelado = false;
  cancelarLink = () => { cancelado = true; };
  const limite = Date.now() + 5 * 60 * 1000;
  while (!cancelado && Date.now() < limite) {
    await esperar(pedido.intervalo);
    if (cancelado) return;
    let situacao;
    try {
      situacao = await nuvio.estadoDoCodigo(pedido);
    } catch { continue; } // tenta outra vez daqui a pouco
    if (situacao === 'pending') continue;
    if (situacao !== 'approved') break; // expirado ou cancelado
    let sessao;
    try {
      sessao = await nuvio.sessaoDoCodigo(pedido);
    } catch {
      mostrar('entrada');
      erroEntrada('erro_ligacao', 'nuvio');
      return;
    }
    return entrouNoNuvio(sessao);
  }
  if (!cancelado) {
    mostrar('entrada');
    erroEntrada('erro_codigo', 'nuvio');
  }
}

async function entrarNoNuvioComSenha(form) {
  erroEntrada(null);
  const botao = form.querySelector('button[type="submit"]');
  botao.disabled = true;
  let sessao;
  try {
    sessao = await nuvio.entrarComSenha(form.email.value.trim(), form.password.value);
  } catch (e) {
    // 400: email ou palavra-passe errados (o Supabase não distingue os dois).
    erroEntrada(e.doNuvio && [400, 401, 422].includes(e.estado) ? 'erro_senha' : 'erro_ligacao', 'nuvio');
    return;
  } finally {
    botao.disabled = false;
  }
  form.reset();
  await entrouNoNuvio(sessao);
}

async function entrouNoNuvio(sessao) {
  contas.nuvio = { conta: 'nuvio', ...sessao, perfil: null, nome: '', perfis: 0 };
  guardado.apagar(CHAVE_VISTA); // com uma conta acabada de juntar, mostra as duas
  guardarContas();
  if (location.pathname !== '/' || location.search) history.replaceState(null, '', '/');
  await escolherPerfil();
}

// Cada perfil tem o seu histórico. Com um só (e sem PIN), entra logo nele.
let perfisDaConta = [];
let perfilComPin = null;
let ultimoErroPerfil = null;

async function escolherPerfil(entrarSeSoUm = true) {
  mostrar('carregar');
  progresso(0.02, textosDe('nuvio').a_ler);
  let lista;
  try {
    lista = await comNuvio((acesso) => nuvio.perfis(acesso));
  } catch (e) {
    falhaNuvio(e);
    return;
  }
  // Uma conta acabada de criar ainda não tem perfis guardados: usa o primeiro.
  perfisDaConta = lista.length ? lista : [{ id: 1, nome: '', cor: null, pin: false }];
  contas.nuvio.perfis = perfisDaConta.length;
  guardarContas();
  if (entrarSeSoUm && perfisDaConta.length === 1 && !perfisDaConta[0].pin) {
    await abrirPerfil(perfisDaConta[0]);
    return;
  }
  mostrar('entrada');
  $('#caixa-entrar').hidden = true;
  $('#caixa-perfil').hidden = false;
  $('#form-pin').hidden = true;
  perfilComPin = null;
  erroPerfil(null);
  const cor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : 'var(--destaque)');
  $('#perfis').innerHTML = perfisDaConta.map((p, i) => `<button type="button" class="perfil" data-i="${i}" aria-pressed="false">
      <span class="avatar" style="background:${cor(p.cor)}" aria-hidden="true">${esc((p.nome || String(p.id)).charAt(0).toUpperCase())}</span>
      <span class="nome">${esc(p.nome || `#${p.id}`)}</span>${p.pin ? '<span class="pin">PIN</span>' : ''}</button>`).join('');
  for (const b of $('#perfis').querySelectorAll('.perfil')) {
    b.addEventListener('click', () => {
      const p = perfisDaConta[Number(b.dataset.i)];
      for (const o of $('#perfis').querySelectorAll('.perfil')) o.setAttribute('aria-pressed', String(o === b));
      erroPerfil(null);
      if (!p.pin) {
        abrirPerfil(p);
        return;
      }
      perfilComPin = p;
      $('#form-pin').hidden = false;
      $('#form-pin').pin.value = '';
      $('#form-pin').pin.focus();
    });
  }
  $('#perfis .perfil')?.focus();
}

function erroPerfil(chave) {
  ultimoErroPerfil = chave || null;
  const el = $('#erro-perfil');
  el.textContent = chave ? textosDe('nuvio')[chave] : '';
  el.hidden = !chave;
}

$('#form-pin').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const form = evento.target;
  const botao = form.querySelector('button[type="submit"]');
  botao.disabled = true;
  let r;
  try {
    r = await comNuvio((acesso) => nuvio.confirmarPin(acesso, perfilComPin.id, form.pin.value));
  } catch (e) {
    // Demasiadas tentativas: o Nuvio responde com um erro em vez de "errado".
    erroPerfil(e.doNuvio && !e.sessaoAcabou ? 'erro_pin_espera' : 'erro_ligacao');
    return;
  } finally {
    botao.disabled = false;
  }
  if (!r.certo) {
    erroPerfil(r.esperar > 0 ? 'erro_pin_espera' : 'erro_pin');
    form.pin.select();
    return;
  }
  form.reset();
  await abrirPerfil(perfilComPin);
});

async function abrirPerfil(p) {
  contas.nuvio.perfil = p.id;
  contas.nuvio.nome = (p.nome || '').split(/\s+/)[0] || '';
  guardarContas();
  await carregarContas();
}

// Ao sair, a sessão termina também no Nuvio (sem esperar pela resposta).
async function terminarNuvio(s) {
  try {
    const acesso = Date.now() < s.expira - 30 * 1000 ? s.acesso : (await nuvio.renovarSessao(s.renovar)).acesso;
    await nuvio.terminarSessao(acesso);
  } catch { /* fica a expirar sozinha */ }
}

// ——— Cinemeta: géneros, realizadores, notas… ———

async function detalhes(ids) {
  const cache = guardado.ler(CHAVE_METAS) || {};
  const fila = [...new Set(ids)].filter((id) => !(id in cache));
  const total = fila.length;
  let feitos = 0;
  if (total) progresso(0.05, t.a_juntar(t.filmes(total)), t.x_de_y(0, t.numero(total)));
  async function trabalhador() {
    while (fila.length) {
      const id = fila.shift();
      try {
        const r = await fetch(`${CINEMETA}${id}.json`);
        if (r.ok) cache[id] = resumirMeta((await r.json()).meta);
        else if (r.status === 404) cache[id] = {};
      } catch { /* fica para a próxima visita */ }
      feitos += 1;
      progresso(0.05 + 0.93 * (feitos / total), null, t.x_de_y(t.numero(feitos), t.numero(total)));
      if (feitos % 100 === 0) guardado.escrever(CHAVE_METAS, cache);
    }
  }
  await Promise.all(Array.from({ length: Math.min(12, total) }, trabalhador));
  if (total) guardado.escrever(CHAVE_METAS, cache);
  return cache;
}

// lido: { vistos, porAcabar }, de lerBiblioteca ou de juntarContas.
let ultimoLido = null;
let ultimasMetas = {};
async function construir(lido) {
  const { vistos, porAcabar } = lido;
  const metas = await detalhes([...vistos, ...porAcabar].map((f) => f.id).filter((id) => /^tt\d+$/.test(id)));
  for (const f of porAcabar) {
    f.ano = metas[f.id]?.a;
    // O progresso do Nuvio não traz o nome do filme: vem do Cinemeta.
    if (metas[f.id]?.n && /^tt\d+$/.test(f.nome)) f.nome = metas[f.id].n;
  }
  ultimoLido = lido;
  ultimasMetas = metas;
  progresso(1);
  contar();
  mostrar('painel');
}

// As vezes de cada filme (com a duração do Cinemeta e a opção dos revistos), o
// resumo e o desenho. Corre outra vez quando a opção muda.
function contar() {
  const { vistos, porAcabar } = ultimoLido;
  acertarVezes(vistos, ultimasMetas, { revisoes: contarRevisoes });
  const r = resumoCompleto(vistos, ultimasMetas, { fuso: FUSO });
  desenhar(r, vistos, porAcabar);
  ultimoDesenho = [r, vistos, porAcabar];
}

$('#contar-revisoes').addEventListener('change', (evento) => {
  contarRevisoes = evento.target.checked;
  guardado.escrever(CHAVE_REVISOES, contarRevisoes);
  if (ultimoLido) contar();
});

// ——— Gráficos ———

const dica = $('#dica');

function ligarDicas(alvo, seletorMarca, conteudo) {
  for (const el of alvo.querySelectorAll(seletorMarca)) {
    const abrir = () => {
      const d = conteudo(Number(el.dataset.i));
      dica.innerHTML = `<strong>${esc(d.titulo)}</strong>${d.detalhe || ''}`;
      dica.hidden = false;
      const marca = (el.querySelector('i') || el).getBoundingClientRect();
      const caixa = dica.getBoundingClientRect();
      const x = Math.min(Math.max(8, marca.left + marca.width / 2 - caixa.width / 2), innerWidth - caixa.width - 8);
      let y = marca.top - caixa.height - 10;
      if (y < 8) y = marca.bottom + 10;
      dica.style.left = `${x}px`;
      dica.style.top = `${y}px`;
    };
    const fechar = () => { dica.hidden = true; };
    el.addEventListener('mouseenter', abrir);
    el.addEventListener('focus', abrir);
    el.addEventListener('mouseleave', fechar);
    el.addEventListener('blur', fechar);
  }
}
addEventListener('scroll', () => { dica.hidden = true; }, { passive: true });

function tabela(cabecalho, linhas) {
  return `<details class="tabela"><summary>${esc(t.ver_tabela)}</summary><div class="tabela-rolar"><table>
    <thead><tr>${cabecalho.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div></details>`;
}

// Marcas "redondas" no eixo vertical: 0, 2, 4, 6 ou 0, 10, 20…
function escala(max) {
  if (max <= 0) return { passo: 1, topo: 1 };
  const bruto = max / 3;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const passo = Math.max(1, Math.ceil([1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto)));
  return { passo, topo: Math.ceil(max / passo) * passo };
}

// Nomes de alguns filmes para a dica, e o convite a clicar.
function detalheDica(valor, filmesDaBarra = [], max = 5) {
  const nomes = filmesDaBarra.map((f) => f.nome);
  return `${esc(t.filmes(valor))}${nomes.length
    ? `<br>${esc(nomes.slice(0, max).join(', '))}${nomes.length > max ? esc(t.e_mais(nomes.length - max)) : ''}
       <br><em>${esc(t.dica_clicar)}</em>`
    : ''}`;
}

const semDados = () => `<p class="mudo pequeno">${esc(t.sem_dados)}</p>`;

// Barras com filmes são botões: clicar (ou Enter/Espaço) abre a página com
// todos os filmes dessa barra.
const atributosMarca = (d) => (d.filmes?.length ? 'role="button" tabindex="0"' : 'role="img" tabindex="0"');

function ligarCliques(alvo, seletorMarca, dados, contexto) {
  for (const el of alvo.querySelectorAll(seletorMarca)) {
    const d = dados[Number(el.dataset.i)];
    if (!d.filmes?.length) continue;
    const abrir = () => { dica.hidden = true; abrirPagina(d.titulo, contexto, d.filmes); };
    el.addEventListener('click', abrir);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(); }
    });
  }
}

// dados: [{ x, valor, titulo, filmes? }]
function colunas(alvo, dados, cabecalho, contexto) {
  const max = Math.max(0, ...dados.map((d) => d.valor));
  const { passo, topo } = escala(max);
  const marcas = [];
  for (let v = 0; v <= topo; v += passo) marcas.push(v);
  const iMax = dados.findIndex((d) => d.valor === max);
  const pct = (v) => `${(v / topo) * 100}%`;
  alvo.innerHTML = `<div class="colunas">
    <div class="eixo-y" aria-hidden="true">${marcas.map((v) => `<span style="bottom:${pct(v)}">${t.numero(v)}</span>`).join('')}</div>
    <div class="area">
      ${marcas.slice(1).map((v) => `<div class="guia" style="bottom:${pct(v)}"></div>`).join('')}
      <div class="barras">${dados.map((d, i) => `<div ${atributosMarca(d)} class="barra${d.filmes?.length ? ' clicavel' : ''}" data-i="${i}"
        aria-label="${esc(`${d.titulo}: ${t.filmes(d.valor)}`)}"><i style="height:${pct(d.valor)}"></i>${
        i === iMax && max > 0 ? `<b style="bottom:${pct(max)}">${t.numero(max)}</b>` : ''}</div>`).join('')}</div>
    </div>
    <div class="eixo-x" aria-hidden="true">${dados.map((d) => `<span>${esc(d.x)}</span>`).join('')}</div>
  </div>${tabela(cabecalho, dados.map((d) => [d.titulo, t.numero(d.valor)]))}`;
  ligarDicas(alvo, '.barra', (i) => ({ titulo: dados[i].titulo, detalhe: detalheDica(dados[i].valor, dados[i].filmes) }));
  ligarCliques(alvo, '.barra', dados, contexto);
}

// dados: [{ nome, valor, filmes? }]
function linhas(alvo, dados, cabecalho, contexto) {
  if (!dados.length) {
    alvo.innerHTML = semDados();
    return;
  }
  const max = Math.max(1, ...dados.map((d) => d.valor));
  for (const d of dados) d.titulo = d.nome;
  alvo.innerHTML = `<div class="linhas">${dados.map((d, i) => `<div ${atributosMarca(d)} class="linha${d.filmes?.length ? ' clicavel' : ''}" data-i="${i}"
      aria-label="${esc(`${d.nome}: ${t.filmes(d.valor)}`)}">
      <span class="nome">${esc(d.nome)}</span>
      <span class="pista"><i style="width:calc(${d.valor / max} * (100% - 3em))"></i><b>${t.numero(d.valor)}</b></span>
    </div>`).join('')}</div>${tabela(cabecalho, dados.map((d) => [d.nome, t.numero(d.valor)]))}`;
  ligarDicas(alvo, '.linha', (i) => ({ titulo: dados[i].nome, detalhe: detalheDica(dados[i].valor, dados[i].filmes) }));
  ligarCliques(alvo, '.linha', dados, contexto);
}

// ——— A página com os filmes de uma barra ———

const janelaFilmes = $('#janela-filmes');
let paginaNoHistorico = false;

function abrirPagina(titulo, contexto, filmesDaBarra) {
  const ordenados = [...filmesDaBarra].sort(maisRecente);
  $('#pagina-titulo').textContent = titulo.charAt(0).toUpperCase() + titulo.slice(1);
  $('#pagina-sub').textContent = `${contexto} · ${t.filmes(ordenados.length)}`;
  $('#pagina-filmes').innerHTML = ordenados.map(cartaoFilme).join('');
  if (!janelaFilmes.open) {
    document.documentElement.classList.add('pagina-aberta');
    janelaFilmes.showModal();
    // O botão "anterior" do navegador (ou do telemóvel) fecha a página.
    history.pushState({ pagina: true }, '', '#filmes');
    paginaNoHistorico = true;
  }
  janelaFilmes.scrollTop = 0;
  $('#pagina-voltar').focus();
}

function fecharPagina() {
  if (paginaNoHistorico) {
    paginaNoHistorico = false;
    history.back(); // o popstate fecha a janela
  } else if (janelaFilmes.open) janelaFilmes.close();
}

$('#pagina-voltar').addEventListener('click', fecharPagina);
// Seja qual for a forma de fechar, o painel de fundo volta a deslocar-se.
janelaFilmes.addEventListener('close', () => document.documentElement.classList.remove('pagina-aberta'));
janelaFilmes.addEventListener('cancel', (e) => { e.preventDefault(); fecharPagina(); }); // tecla Esc
addEventListener('popstate', () => {
  paginaNoHistorico = false;
  if (janelaFilmes.open) janelaFilmes.close();
});

// ——— Desenhar o painel ———

let lista = { vistos: [], mostrados: 60 };

function desenhar(r, vistos, porAcabar) {
  $('#aviso-demo').hidden = estado.modo !== 'demo';
  // Só com o Nuvio não há revistos a contar (não guarda o tempo a dar).
  $('#opcao-revisoes').hidden = estado.modo === 'nuvio';
  $('#contar-revisoes').checked = contarRevisoes;

  // O número grande
  const nome = (leStremio() && contas.stremio?.nome) || (leNuvio() && contas.nuvio?.nome) || '';
  $('#ola').textContent = nome ? t.ola(nome) : t.ja_viste;
  $('#total').innerHTML = `${t.numero(r.total)}<small>${esc(t.filme_palavra(r.total))}</small>`;
  const horasCinema = Math.round(r.minutosVistos / 60);
  const inicio = r.desde ? partes(r.desde, FUSO) : null;
  $('#frase').textContent = r.total
    ? [inicio && t.desde(t.meses[inicio.mes - 1], inicio.ano), horasCinema && t.horas_cinema(t.numero(horasCinema)),
      r.notaMedia && t.nota_media_frase(t.decimal(r.notaMedia))].filter(Boolean).join(' · ')
    : t.sem_filmes;

  // Os quadradinhos. O Nuvio não guarda o tempo a dar nem quantas vezes se
  // viu cada filme: só com ele, esses dois ficam de fora (juntos, são os do
  // Stremio). Juntos, o da nota (que já está na frase) dá lugar a quantos
  // filmes estão nas duas contas.
  const comReproducao = estado.modo !== 'nuvio';
  const juntos = estado.modo === 'juntos';
  const nas = (conta) => vistos.filter((f) => f.em?.length === 1 && f.em[0] === conta).length;
  const anoPassado = r.porAno.get(r.anoAtual - 1) || 0;
  const decadaFavorita = r.decadas.length ? [...r.decadas].sort((a, b) => b[1] - a[1])[0] : null;
  const tiles = [
    [t.t_horas, t.numero(horasCinema), horasCinema >= 24 ? t.t_dias_seguidos(t.numero(horasCinema / 24)) : t.t_duracao],
    comReproducao && [t.t_tempo, `${t.numero(horasDe(r.tempoReal))} h`, t.t_tempo_nota],
    [t.t_ano(r.anoAtual), t.numero(r.esteAno), t.t_ano_nota(t.filmes(anoPassado), r.anoAtual - 1)],
    comReproducao && contarRevisoes && [t.t_revistos, t.numero(r.revistos), t.t_revistos_nota],
    juntos && [t.t_nos_dois, t.numero(vistos.filter((f) => f.em?.length > 1).length),
      t.t_nos_dois_nota(t.numero(nas('stremio')), t.numero(nas('nuvio')))],
    !juntos && r.notaMedia && [t.t_nota, t.decimal(r.notaMedia), t.t_nota_nota],
    r.generos[0] && [t.t_genero, t.genero(r.generos[0][0]), t.filmes(r.generos[0][1]), true],
    decadaFavorita && [t.t_decada, t.decada(decadaFavorita[0]), t.filmes(decadaFavorita[1]), true],
    r.realizadores[0] && [t.t_realizador, r.realizadores[0][0], t.filmes(r.realizadores[0][1]), true],
  ].filter(Boolean);
  $('#mosaico').innerHTML = tiles.map(([rotulo, valor, nota, texto]) => `<div class="tile">
    <div class="rotulo">${esc(rotulo)}</div><div class="valor${texto ? ' texto' : ''}">${esc(valor)}</div>
    <div class="nota">${esc(nota)}</div></div>`).join('');

  // Ao longo do tempo
  const filmesPor = (chave) => {
    const m = new Map();
    for (const f of vistos) {
      if (!f.quando) continue;
      const k = chave(partes(f.quando, FUSO));
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(f);
    }
    return m;
  };
  const porMesFilmes = filmesPor((p) => `${p.ano}-${String(p.mes).padStart(2, '0')}`);
  const porAnoFilmes = filmesPor((p) => p.ano);
  const agora = partes(Date.now(), FUSO);
  const tempo = {
    mes: () => {
      const dados = [];
      for (let i = 23; i >= 0; i--) {
        const total = agora.ano * 12 + (agora.mes - 1) - i;
        const ano = Math.floor(total / 12);
        const mes = (total % 12) + 1;
        const k = `${ano}-${String(mes).padStart(2, '0')}`;
        dados.push({
          x: mes === 1 ? String(ano) : mes % 3 === 1 ? t.mesesCurtos[mes - 1] : '',
          valor: r.porMes.get(k) || 0, titulo: t.mesAno(k), filmes: porMesFilmes.get(k) || [],
        });
      }
      colunas($('#g-tempo'), dados, [t.col_mes, t.col_filmes], t.g_tempo);
    },
    ano: () => {
      const anos = [...r.porAno.keys()];
      const dados = [];
      if (anos.length) for (let a = anos[0]; a <= agora.ano; a++) dados.push({ x: String(a), valor: r.porAno.get(a) || 0, titulo: String(a), filmes: porAnoFilmes.get(a) || [] });
      colunas($('#g-tempo'), dados, [t.col_ano, t.col_filmes], t.g_tempo);
    },
  };
  for (const b of document.querySelectorAll('[data-tempo]')) {
    b.onclick = () => {
      for (const o of document.querySelectorAll('[data-tempo]')) o.setAttribute('aria-pressed', String(o === b));
      tempo[b.dataset.tempo]();
    };
  }
  tempo[document.querySelector('[data-tempo][aria-pressed="true"]').dataset.tempo]();

  // Géneros e décadas
  const filmesDe = (campo) => {
    const m = new Map();
    for (const f of vistos) for (const v of f[campo] || []) { if (!m.has(v)) m.set(v, []); m.get(v).push(f); }
    return m;
  };
  const porGenero = filmesDe('generos');
  linhas($('#g-generos'), r.generos.slice(0, 10).map(([g, n]) => ({ nome: t.genero(g), valor: n, filmes: porGenero.get(g) })), [t.col_genero, t.col_filmes], t.g_generos);
  const porDecada = new Map();
  for (const f of vistos) if (f.ano) { const d = Math.floor(f.ano / 10) * 10; if (!porDecada.has(d)) porDecada.set(d, []); porDecada.get(d).push(f); }
  if (r.decadas.length) {
    const dados = [];
    for (let d = r.decadas[0][0]; d <= r.decadas[r.decadas.length - 1][0]; d += 10) {
      dados.push({ x: String(d), valor: porDecada.get(d)?.length || 0, titulo: t.decada(d), filmes: porDecada.get(d) || [] });
    }
    colunas($('#g-decadas'), dados, [t.col_decada, t.col_filmes], t.g_decadas);
  } else $('#g-decadas').innerHTML = semDados();

  // Dias e horas
  const porDiaFilmes = filmesPor((p) => p.semana);
  colunas($('#g-dias'), t.diasCurtos.map((d, i) => ({ x: d, valor: r.porSemana[i], titulo: t.dias[i], filmes: porDiaFilmes.get(i) || [] })), [t.col_dia, t.col_filmes], t.g_dias);
  const avisoData = r.semData ? t.sem_data_aviso(t.filmes(r.semData), r.semData) : '';
  $('#t-tempo').textContent = t.sub_tempo + avisoData;
  $('#t-dias').textContent = (r.ultimos.length ? t.ves_mais(t.noDia(r.diaFavorito)) : '') + avisoData;
  const porHoraFilmes = filmesPor((p) => p.hora);
  colunas($('#g-horas'), r.porHora.map((n, h) => ({ x: h % 3 === 0 ? t.hora(h) : '', valor: n, titulo: t.das_as(h, (h + 1) % 24), filmes: porHoraFilmes.get(h) || [] })), [t.col_hora, t.col_filmes], t.g_horas);
  $('#t-horas').textContent = (r.ultimos.length ? t.sub_horas(t.periodo(r.horaFavorita)) : '') + avisoData;

  // Realizadores, atores, países
  const porRealizador = filmesDe('realizadores');
  const porAtor = filmesDe('elenco');
  const porPais = filmesDe('paises');
  linhas($('#g-realizadores'), r.realizadores.slice(0, 8).map(([n, v]) => ({ nome: n, valor: v, filmes: porRealizador.get(n) })), [t.col_realizador, t.col_filmes], t.g_realizadores);
  linhas($('#g-atores'), r.atores.slice(0, 8).map(([n, v]) => ({ nome: n, valor: v, filmes: porAtor.get(n) })), [t.col_ator, t.col_filmes], t.g_atores);
  linhas($('#g-paises'), r.paises.slice(0, 8).map(([n, v]) => ({ nome: t.pais(n), valor: v, filmes: porPais.get(n) })), [t.col_pais, t.col_filmes], t.g_paises);

  // Destaques
  const maisRevisto = r.maisRevistos[0];
  const destaques = [
    r.melhores[0] && [t.d_melhor, r.melhores[0], t.no_imdb(t.decimal(r.melhores[0].nota))],
    r.piores[0] && r.piores[0] !== r.melhores[0] && [t.d_pior, r.piores[0], t.no_imdb(t.decimal(r.piores[0].nota))],
    r.maisLongo && [t.d_longo, r.maisLongo, duracao(r.maisLongo.minutos)],
    r.maisCurto && r.maisCurto !== r.maisLongo && [t.d_curto, r.maisCurto, duracao(r.maisCurto.minutos)],
    r.maisAntigo && [t.d_antigo, r.maisAntigo, t.estreou(r.maisAntigo.ano)],
    maisRevisto && [t.d_revisto, maisRevisto, t.visto_vezes(t.vezes(maisRevisto.vezes))],
  ].filter(Boolean);
  $('#destaques').innerHTML = destaques.map(([etiqueta, f, det]) => `<a class="destaque" href="${linkStremio(f.id)}" title="${esc(t.abrir_stremio)}">
      <span class="etiqueta">${esc(etiqueta)}</span>${capa(f)}
      <span class="titulo">${esc(f.nome)}</span><span class="det">${esc(det)}</span></a>`).join('')
    || semDados();

  // A meio
  $('#cartao-meio').hidden = !porAcabar.length;
  $('#meio').innerHTML = porAcabar.slice(0, 12).map((f) => {
    const visto = t.pct_visto(Math.round(f.progresso * 100));
    return `<a class="filme" href="${linkStremio(f.id)}" title="${esc(t.continuar_stremio)}">
      ${capa(f, `<span class="meio" aria-label="${esc(visto)}"><i style="width:${f.progresso * 100}%"></i></span>`)}
      <span class="titulo">${esc(f.nome)}</span><span class="det">${esc(visto)}</span></a>`;
  }).join('');

  // A lista toda (mantém os filtros escolhidos se a língua mudar)
  const generoAntes = $('#filtro-genero').value;
  const anoAntes = $('#filtro-ano').value;
  const mesmaLista = lista.vistos === vistos;
  lista = { vistos, mostrados: mesmaLista ? lista.mostrados : 60 };
  $('#filtro-genero').innerHTML = `<option value="">${esc(t.todos_generos)}</option>`
    + r.generos.map(([g, n]) => `<option value="${esc(g)}">${esc(t.genero(g))} (${n})</option>`).join('');
  const anos = [...r.porAno].sort((a, b) => b[0] - a[0]);
  $('#filtro-ano').innerHTML = `<option value="">${esc(t.qualquer_ano)}</option>`
    + anos.map(([a, n]) => `<option value="${a}">${esc(t.vistos_em(a, n))}</option>`).join('')
    + (r.semData ? `<option value="sem">${esc(t.sem_data_certa(r.semData))}</option>` : '');
  if (mesmaLista) {
    $('#filtro-genero').value = generoAntes;
    $('#filtro-ano').value = anoAntes;
  } else $('#procurar').value = '';
  desenharLista();
}

// Abre o filme na aplicação da conta aberta.
const linkStremio = (id) => (estado.modo === 'nuvio'
  ? `nuvio://meta?type=movie&id=${encodeURIComponent(id)}`
  : `stremio:///detail/movie/${encodeURIComponent(id)}/${encodeURIComponent(id)}`);

function capa(f, extra = '') {
  return `<span class="capa"><span class="sem-capa">${esc(f.nome)}</span>${
    f.poster ? `<img loading="lazy" src="${esc(f.poster)}" alt="">` : ''}${
    f.vezes > 1 ? `<span class="selo">${f.vezes}×</span>` : ''}${extra}</span>`;
}
// Capas que não existem: fica o nome do filme.
document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG' && e.target.closest('.capa')) e.target.remove(); }, true);

const ORDENAR = {
  recentes: maisRecente,
  antigos: maisAntigo,
  nota: (a, b) => (b.nota || 0) - (a.nota || 0),
  estreia: (a, b) => (b.ano || 0) - (a.ano || 0),
  revistos: (a, b) => b.vezes - a.vezes || maisRecente(a, b),
  az: (a, b) => a.nome.localeCompare(b.nome, t.local),
};

function desenharLista() {
  const q = semAcentos($('#procurar').value.trim());
  const g = $('#filtro-genero').value;
  const ano = $('#filtro-ano').value;
  const doAno = (f) => !ano || (ano === 'sem' ? !f.quando : f.quando && partes(f.quando, FUSO).ano === Number(ano));
  const escolhidos = lista.vistos
    .filter((f) => (!g || f.generos.includes(g)) && doAno(f)
      && (!q || semAcentos([f.nome, ...f.realizadores, ...f.elenco].join(' ')).includes(q)))
    .sort(ORDENAR[$('#ordem').value] || ORDENAR.recentes);
  const total = lista.vistos.length;
  $('#t-lista').textContent = escolhidos.length === total ? t.filmes(total) : t.n_de_total(t.filmes(escolhidos.length), t.numero(total));
  $('#lista').innerHTML = escolhidos.slice(0, lista.mostrados).map(cartaoFilme).join('')
    || `<p class="mudo">${esc(t.nenhum)}</p>`;
  $('#ver-mais').hidden = escolhidos.length <= lista.mostrados;
}

// Capa, título, ano · nota · quando o viste. Usado na lista e na página de uma barra.
function cartaoFilme(f) {
  const p = f.quando ? partes(f.quando, FUSO) : null;
  const quando = p ? `${p.dia} ${t.mesesCurtos[p.mes - 1]} ${p.ano}` : t.sem_data;
  return `<a class="filme" href="${linkStremio(f.id)}" title="${esc(t.abrir_stremio)}">
      ${capa(f)}<span class="titulo">${esc(f.nome)}</span>
      <span class="det">${[f.ano, f.nota && `★ ${t.decimal(f.nota)}`, quando].filter(Boolean).map(esc).join(' · ')}</span></a>`;
}

$('#procurar').addEventListener('input', () => { lista.mostrados = 60; desenharLista(); });
$('#ordem').addEventListener('change', () => { lista.mostrados = 60; desenharLista(); });
$('#filtro-genero').addEventListener('change', () => { lista.mostrados = 60; desenharLista(); });
$('#filtro-ano').addEventListener('change', () => { lista.mostrados = 60; desenharLista(); });
$('#descarregar').addEventListener('click', descarregar);
$('#ver-mais').addEventListener('click', () => { lista.mostrados += 120; desenharLista(); });

// Lista em CSV com ";" e acentos, que o Excel abre bem.
function descarregar() {
  const celula = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const dataHora = (ms) => {
    const p = partes(ms, FUSO);
    return `${p.ano}-${String(p.mes).padStart(2, '0')}-${String(p.dia).padStart(2, '0')} ${String(p.hora).padStart(2, '0')}h`;
  };
  const linhasCsv = [t.csv_colunas]
    .concat([...lista.vistos].sort(maisRecente).map((f) => [
      f.nome, f.ano || '',
      f.quando ? dataHora(f.quando) : f.dataStremio ? dataHora(f.dataStremio) : '',
      f.quando ? t.csv_sim : t.csv_nao,
      f.vezes, f.generos.map(t.genero).join(', '), f.realizadores.join(', '),
      f.nota ? t.decimal(f.nota) : '', f.minutos || '',
    ]));
  const texto = '﻿' + linhasCsv.map((l) => l.map(celula).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  a.download = t.csv_ficheiro;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ——— Instalar a extensão no Stremio ———

// O link leva a língua do painel, por isso é feito de novo de cada vez.
async function linkDaExtensao() {
  if (estado.modo === 'demo') return t.lingua === 'pt' ? 'demo' : `demo-${t.lingua}`;
  if (estado.modo === 'nuvio') throw new Error('a extensão é só para contas do Stremio');
  const pedido = leStremio() ? { authKey: contas.stremio.authKey } : { cfg: estado.cfg };
  const r = await fetch('/api/ligar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...pedido, fuso: FUSO, lingua: t.lingua, revisoes: contarRevisoes }),
  });
  if (!r.ok) throw new Error(String(r.status));
  return (await r.json()).cfg;
}

$('#instalar').addEventListener('click', async () => {
  const botao = $('#instalar');
  botao.disabled = true;
  try {
    const cfg = await linkDaExtensao();
    const url = `${location.origin}/${cfg}/manifest.json`;
    $('#instalar-url').value = url;
    $('#instalar-abrir').href = url.replace(/^https?:\/\//, 'stremio://');
    // O Stremio troca stremio:// por https://, que não existe num endereço local:
    // aqui só serve copiar o link e colá-lo na pesquisa das extensões.
    const local = location.protocol === 'http:';
    $('#instalar-abrir').hidden = local;
    $('#instalar-local').hidden = !local;
    $('#instalar-cuidado').hidden = eDemo(cfg);
    $('#janela-instalar').showModal();
  } catch {
    alert(t.erro_instalar);
  } finally {
    botao.disabled = false;
  }
});
$('#instalar-fechar').addEventListener('click', () => $('#janela-instalar').close());
$('#instalar-copiar').addEventListener('click', async () => {
  const campo = $('#instalar-url');
  try { await navigator.clipboard.writeText(campo.value); } catch { campo.select(); document.execCommand('copy'); }
  $('#instalar-copiar').textContent = t.copiado;
  setTimeout(() => { $('#instalar-copiar').textContent = t.copiar; }, 2000);
});

// ——— Botões da entrada ———

// Sai das duas contas (a sessão do Nuvio termina também do lado dele).
function sair() {
  if (contas.nuvio?.renovar) terminarNuvio(contas.nuvio);
  contas.stremio = null;
  contas.nuvio = null;
  leituras = {};
  guardarContas();
  guardado.apagar(CHAVE_VISTA);
  estado = { modo: null, cfg: null };
  if (location.pathname !== '/' || location.search) history.replaceState(null, '', '/');
  erroEntrada(null);
  mostrar('entrada');
}

$('#entrar-link').addEventListener('click', entrarComLink);
$('#entrar-nuvio').addEventListener('click', entrarNoNuvio);
$('#cancelar-link').addEventListener('click', () => { cancelarLink?.(); mostrar('entrada'); });
$('#form-login').addEventListener('submit', entrarComPalavraPasse);
$('#trocar-perfil').addEventListener('click', () => escolherPerfil(false));
// Cancelar a escolha: volta ao perfil que estava aberto; se ainda não havia
// nenhum, desiste do Nuvio (e volta à conta do Stremio, se houver).
$('#cancelar-perfil').addEventListener('click', () => {
  if (contas.nuvio && contas.nuvio.perfil == null) {
    terminarNuvio(contas.nuvio);
    contas.nuvio = null;
    guardarContas();
  }
  carregarContas(true);
});
$('#ver-exemplo').addEventListener('click', () => {
  estado = { modo: 'demo', cfg: 'demo' };
  carregarDoServidor('demo');
});
$('#sair').addEventListener('click', sair);
// "Ver os meus filmes" no exemplo: as contas deste navegador, ou a entrada.
$('#demo-entrar').addEventListener('click', () => {
  if (location.pathname !== '/' || location.search) history.replaceState(null, '', '/');
  erroEntrada(null);
  carregarContas();
});
// Juntar a outra conta: a entrada, só com ela.
$('#juntar').addEventListener('click', () => {
  erroEntrada(null);
  mostrar('entrada');
});
$('#voltar-painel').addEventListener('click', () => {
  cancelarLink?.();
  erroEntrada(null);
  carregarContas(true);
});
for (const b of document.querySelectorAll('[data-vista]')) {
  b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    guardado.escrever(CHAVE_VISTA, b.dataset.vista);
    carregarContas(true);
  });
}

// ——— Arranque ———

// Até à versão 1.3.0 havia uma só sessão, a do Stremio ou a do Nuvio, na mesma chave.
const antiga = guardado.ler(CHAVE_SESSAO);
if (antiga?.conta === 'nuvio') {
  guardado.escrever(CHAVE_NUVIO, antiga);
  guardado.apagar(CHAVE_SESSAO);
}
const sessaoStremio = guardado.ler(CHAVE_SESSAO);
const sessaoNuvio = guardado.ler(CHAVE_NUVIO);
contas.stremio = sessaoStremio?.authKey ? sessaoStremio : null;
contas.nuvio = sessaoNuvio?.renovar ? sessaoNuvio : null;

aplicarTextos();
if (pedeExemplo) {
  estado = { modo: 'demo', cfg: 'demo' };
  carregarDoServidor('demo');
} else if (cfgDoStremio) {
  estado = { modo: 'stremio', cfg: cfgDoStremio };
  carregarDoServidor(cfgDoStremio);
} else {
  carregarContas();
}
