/* Braun OnLine — app.js
 * Versão 3.11 · 2026/2027
 */
'use strict';

/* ============================================================
   0) CONFIGURAÇÕES EDITÁVEIS
   ============================================================ */
const EMAILS_PEDIDOS = ['rubens.santos@bbraun.com', 'rafael3.silva@bbraun.com'];   // destinatários (campo Para)
const VOTACAO_TURMAS = ['A', 'B', 'C', 'D'];   // turmas que participam da votação do Colaborador do Mês
const VOTO_API = 'https://script.google.com/macros/s/AKfycbw-hlvGTZcLyUj56qacfiCqSElEVyWpE_gJOxMoxMgfdJmRfAgsExj2GNS_NqIOwyyi/exec';   // URL do aplicativo da Web (Apps Script, termina em /exec) que informa se a matrícula já votou no mês. Vazio = só a trava deste aparelho

/* ============================================================
   1) CONSTANTES DE CONFIGURAÇÃO
   ============================================================ */
const ESCALA_CONFIG = Object.freeze({
  BR:    { baseDate: new Date(2026, 0, 18), cicloDias: 4, metadeCiclo: 2 },
  MNT:   { baseDate: new Date(2026, 2, 6),  cicloDias: 4, metadeCiclo: 2 },
  '1x1': { baseDate: new Date(2026, 0, 1) }
});

const SCHEMA_VERSION = 1;

const BACKUP_KEYS = [
  'braun_nome_completo','braun_matricula','braun_turma_perfil','braun_ano','braun_setor',
  'braun_last_region','braun_turma_BR','braun_turma_MNT','braun_turma_1x1','braun_sabados_5x2','braun_feriados_trab_5x2','braun_horas_5x2',
  'braun_ferias_inicio','braun_ferias_fim','braun_dark_mode',
  'braun_minimal_greeting','braun_voice_response','braun_voz_genero','braun_voz_nome_f','braun_voz_nome_m','braun_haptic',
  'braun_cartilhas_lidas','braun_conquistas','braun_quizzes_acertados','braun_quiz_ok','braun_quiz_melhor','braun_honra_data','braun_honra_turma',
  'braun_novidades_lidas','logs_v26'
];

/* ============================================================
   2) STORAGE HELPERS
   ============================================================ */
function getStorageValue(key) {
  try { return localStorage.getItem(key); } catch (e) {
    try { return sessionStorage.getItem(key); } catch (f) { return null; }
  }
}
function getJSON(key, fallback) {
  try {
    const raw = getStorageValue(key);
    if (raw === null || raw === undefined || raw === '') return fallback;
    const v = JSON.parse(raw);
    if (Array.isArray(fallback)) return Array.isArray(v) ? v : fallback;
    return (v !== null && typeof v === 'object' && !Array.isArray(v)) ? v : fallback;
  } catch (e) { return fallback; }
}
window.__braunErrors = window.__braunErrors || [];
function registrarErro(onde, err) {
  try {
    window.__braunErrors.push(onde + ': ' + (err && err.message ? err.message : String(err)));
    console.error('[Braun] ' + onde, err);
  } catch (e) {}
}
function safeRun(nome, fn) {
  try { fn(); } catch (err) { registrarErro(nome, err); }
}
function setStorageValue(key, value) {
  try { localStorage.setItem(key, value); } catch (e) {
    try { sessionStorage.setItem(key, value); } catch (f) {}
  }
}
function removeStorageValue(key) {
  try { localStorage.removeItem(key); } catch (e) {
    try { sessionStorage.removeItem(key); } catch (f) {}
  }
}

/* ============================================================
   3) UTILITÁRIOS
   ============================================================ */
function dec(str) {
  if (!str) return '';
  var txt = document.createElement('textarea');
  txt.innerHTML = str;
  return txt.value;
}
function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
function haptic(ms) { /* no-op — API desativada */ }

/* ============================================================
   4) TOAST SYSTEM
   ============================================================ */
function toast(mensagem, tipo, duracaoMs) {
  tipo = tipo || 'info';
  duracaoMs = duracaoMs || 3200;
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast ' + tipo;
  const icones = { sucesso: 'check_circle', erro: 'error', info: 'info', aviso: 'warning' };
  el.innerHTML = '<span class="material-symbols-outlined">' + (icones[tipo] || 'info') + '</span><div class="toast-msg">' + escapeHtml(mensagem) + '</div>';
  container.appendChild(el);
  setTimeout(function () {
    el.classList.add('saindo');
    setTimeout(function () { el.remove(); }, 320);
  }, duracaoMs);
}
function toastConfirm(mensagem, onConfirm) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast aviso';
  el.innerHTML = '<span class="material-symbols-outlined">help</span><div style="flex:1;"><div class="toast-msg">' + escapeHtml(mensagem) + '</div><div class="toast-actions"><button data-action="ok">Confirmar</button><button data-action="cancel" class="secundario">Cancelar</button></div></div>';
  el.querySelector('[data-action="ok"]').addEventListener('click', function () { el.remove(); onConfirm(true); });
  el.querySelector('[data-action="cancel"]').addEventListener('click', function () { el.remove(); onConfirm(false); });
  container.appendChild(el);
  setTimeout(function () { if (el.parentNode) el.remove(); }, 8000);
}

/* ============================================================
   5) LRU CACHE
   ============================================================ */
function LRUCache(max) { this.max = max || 800; this.map = new Map(); }
LRUCache.prototype.get = function (k) { if (!this.map.has(k)) return undefined; var v = this.map.get(k); this.map.delete(k); this.map.set(k, v); return v; };
LRUCache.prototype.set = function (k, v) { if (this.map.has(k)) this.map.delete(k); this.map.set(k, v); if (this.map.size > this.max) { var f = this.map.keys().next().value; this.map.delete(f); } };
LRUCache.prototype.clear = function () { this.map.clear(); };

/* ============================================================
   6) MODAL FOCUS TRAP
   ============================================================ */
let activeModalElement = null;
let lastFocusedElement = null;
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

function trapFocus(e) {
  if (!activeModalElement) return;
  const focusable = activeModalElement.querySelectorAll(FOCUSABLE);
  if (!focusable.length) return;
  const first = focusable[0], last = focusable[focusable.length - 1];
  const isTab = e.key === 'Tab' || e.keyCode === 9;
  if (!isTab) return;
  if (e.shiftKey) { if (document.activeElement === first || document.activeElement === activeModalElement) { e.preventDefault(); last.focus(); } }
  else { if (document.activeElement === last) { e.preventDefault(); first.focus(); } }
}
function prepararModais() {
  document.querySelectorAll('.bottom-modal').forEach(function (m) {
    if (m.querySelector('.modal-bar')) return;
    const bar = document.createElement('div'); bar.className = 'modal-bar';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'modal-x';
    btn.setAttribute('data-action', 'close-modals'); btn.setAttribute('aria-label', 'Voltar');
    btn.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">undo</span><span>Voltar</span>';
    bar.appendChild(btn); m.insertBefore(bar, m.firstChild);
  });
}
function focusModal(modalId) {
  const overlay = document.getElementById('overlay');
  const modal = document.getElementById(modalId);
  if (!modal) return;
  // Garante que o menu lateral (z-index 3600) nunca fique por cima de um modal (z-index 2000)
  const drawer = document.getElementById('hamburgerDrawer');
  if (drawer && drawer.classList.contains('open')) closeHamburger();
  lastFocusedElement = document.activeElement;
  overlay.style.display = 'block';
  modal.scrollTop = 0;
  modal.classList.add('show');
  requestAnimationFrame(function () { modal.scrollTop = 0; });
  const main = document.getElementById('main-content');
  const header = document.querySelector('header');
  if (main) main.setAttribute('aria-hidden', 'true');
  if (header) header.setAttribute('aria-hidden', 'true');
  if (activeModalElement) document.removeEventListener('keydown', trapFocus);
  activeModalElement = modal;
  document.addEventListener('keydown', trapFocus);
  // O foco inicial vai para a própria aba (e não para o primeiro campo): assim o teclado do celular
  // só aparece quando a pessoa toca em um campo. A aba continua anunciada (role=dialog) e o Tab segue normal.
  modal.setAttribute('tabindex', '-1');
  setTimeout(function () { modal.focus({ preventScroll: true }); modal.scrollTop = 0; }, 50);
}
function closeAllModals() {
  if (typeof pararVoz === 'function') pararVoz();
  document.getElementById('overlay').style.display = 'none';
  document.querySelectorAll('.bottom-modal').forEach(function (el) { el.classList.remove('show'); });
  document.removeEventListener('keydown', trapFocus);
  activeModalElement = null;
  const main = document.getElementById('main-content');
  const header = document.querySelector('header');
  if (main) main.removeAttribute('aria-hidden');
  if (header) header.removeAttribute('aria-hidden');
  if (lastFocusedElement && lastFocusedElement.focus) { lastFocusedElement.focus(); lastFocusedElement = null; }
}

/* ============================================================
   7) CACHES E FERIADOS
   ============================================================ */
let cachedFerias = null;
function getFeriasRange() {
  if (cachedFerias) return cachedFerias;
  cachedFerias = { inicio: getStorageValue('braun_ferias_inicio'), fim: getStorageValue('braun_ferias_fim') };
  return cachedFerias;
}
function clearFeriasCache() { cachedFerias = null; }

const _escalaCache = new LRUCache(800);
const weekNumberCache = new LRUCache(900);
let cachedStats = {};
let feriadosCache = {};

function calculaPascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}
function getFeriados(ano) {
  if (feriadosCache[ano]) return feriadosCache[ano];
  const f = {
    '01-01':'Ano Novo','04-21':'Tiradentes','04-23':'São Jorge','05-01':'Dia do Trabalho',
    '09-07':'Independência','09-22':'Aniv. São Gonçalo','10-12':'N. S. Aparecida',
    '11-02':'Finados','11-15':'Proclamação da República','11-20':'Consciência Negra','12-25':'Natal'
  };
  const p = calculaPascoa(ano);
  const car = new Date(p.getTime() - 47 * 86400000);
  const ss = new Date(p.getTime() - 2 * 86400000);
  const ck = String(car.getMonth() + 1).padStart(2, '0') + '-' + String(car.getDate()).padStart(2, '0');
  const sk = String(ss.getMonth() + 1).padStart(2, '0') + '-' + String(ss.getDate()).padStart(2, '0');
  if (!f[ck]) f[ck] = 'Carnaval';
  if (!f[sk]) f[sk] = 'Sexta-Feira Santa';
  feriadosCache[ano] = f;
  return f;
}
function getWeekNumberCached(d) {
  const key = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
  let v = weekNumberCache.get(key);
  if (v !== undefined) return v;
  v = getWeekNumber(d);
  weekNumberCache.set(key, v);
  return v;
}
function getWeekNumber(d) {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const ys = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - ys) / 86400000) + 1) / 7);
}

/* ============================================================
   8) ESTADO GLOBAL
   ============================================================ */
let currentRegion = getStorageValue('braun_last_region') || 'BR';
let dataAtiva = '';
const translations = {
  BR:    { statusTrab: 'TRABALHANDO', statusFolga: 'DE FOLGA',  days: ['S','T','Q','Q','S','S','D'] },
  MNT:   { statusTrab: 'TRABALHANDO', statusFolga: 'FOLGA MNT', days: ['S','T','Q','Q','S','S','D'] },
  '1x1': { statusTrab: 'TRABALHANDO', statusFolga: 'FOLGA 1x1', days: ['S','T','Q','Q','S','S','D'] },
  '5x2': { statusTrab: 'TRABALHANDO', statusFolga: 'DE FOLGA',  days: ['S','T','Q','Q','S','S','D'] }
};
let currentAno = parseInt(getStorageValue('braun_ano')) || 2026;
let currentTurma = getStorageValue('braun_turma_' + currentRegion) || 'AC';
let mesAtualVisivel = new Date().getMonth();
let anoAtualVisivel = currentAno;

/* ============================================================
   9) LÓGICA DE ESCALA
   ============================================================ */
function checkBR(dt, t) {
  const k = 'BR_' + dt.getFullYear() + '_' + dt.getMonth() + '_' + dt.getDate() + '_' + t;
  let v = _escalaCache.get(k); if (v !== undefined) return v;
  const c = ESCALA_CONFIG.BR;
  const diff = Math.floor((dt.getTime() - c.baseDate.getTime()) / 86400000);
  const isA = (((diff % c.cicloDias) + c.cicloDias) % c.cicloDias) < c.metadeCiclo;
  v = { isA: isA, trab: (t === 'AC' && isA) || (t === 'BD' && !isA) };
  _escalaCache.set(k, v); return v;
}
function checkMnt(dt, t) {
  const k = 'MNT_' + dt.getFullYear() + '_' + dt.getMonth() + '_' + dt.getDate() + '_' + t;
  let v = _escalaCache.get(k); if (v !== undefined) return v;
  const c = ESCALA_CONFIG.MNT;
  const diff = Math.floor((dt.getTime() - c.baseDate.getTime()) / 86400000);
  const ciclo = ((diff % c.cicloDias) + c.cicloDias) % c.cicloDias;
  const isEG = ciclo < c.metadeCiclo;
  v = { isEG: isEG, trab: (t === 'EG' ? isEG : !isEG) };
  _escalaCache.set(k, v); return v;
}
function check1x1(dt, turma) {
  const k = '1x1_' + dt.getFullYear() + '_' + dt.getMonth() + '_' + dt.getDate() + '_' + turma;
  let v = _escalaCache.get(k); if (v !== undefined) return v;
  const c = ESCALA_CONFIG['1x1'];
  const diff = Math.floor((dt.getTime() - c.baseDate.getTime()) / 86400000);
  const isEquipeA = (turma === '1x1A' || turma === '1x1C');
  const par = (((diff % 2) + 2) % 2) === 0;
  const trab = isEquipeA ? par : !par;
  v = { trab: trab, isEquipeA: isEquipeA };
  _escalaCache.set(k, v); return v;
}
function isTurnoNoite1x1(t) { return t === '1x1C' || t === '1x1D'; }

/* ---- Escala 5x2: segunda a sexta + sábados marcados pelo usuário (normalmente 2 por mês) ----
   Os sábados ficam em localStorage 'braun_sabados_5x2' no formato {"2026-11":[7,21]}.
   Feriado em dia útil = folga. Sábado marcado trabalha mesmo se for feriado. */
function getSabados5x2() { return getJSON('braun_sabados_5x2', {}); }
/* Feriados trabalhados (dia útil): 'braun_feriados_trab_5x2' no formato {"2026-11":[20]}.
   Cada feriado trabalhado substitui um dos 2 sábados do mês (cota de sábados = 2 - feriados trabalhados). */
function getFeriadosTrab5x2() { return getJSON('braun_feriados_trab_5x2', {}); }
function qtdFeriadosTrab5x2(dt) { const l = getFeriadosTrab5x2()[chaveMes5x2(dt)]; return Array.isArray(l) ? l.length : 0; }
function isFeriadoTrabalhado5x2(dt) { const l = getFeriadosTrab5x2()[chaveMes5x2(dt)]; return Array.isArray(l) && l.indexOf(dt.getDate()) > -1; }
function nomeFeriadoUtil5x2(dt) {
  const dow = dt.getDay(); if (dow < 1 || dow > 5) return '';
  const mmdd = String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  return getFeriados(dt.getFullYear())[mmdd] || '';
}
function cotaSabados5x2(dt) { return Math.max(0, 2 - qtdFeriadosTrab5x2(dt)); }

/* ---- Horas semanais e extras (MEDICAL) ----
   Limite semanal automático conforme a EC 141/2026: 44h até 15/12/2026, 42h até 15/12/2027, 40h depois.
   Na semana de virada o limite é proporcional aos dias de cada regime. Extra = horas da semana (seg. a dom.) acima do limite.
   Horas por dia: dia útil, sábado trabalhado e feriado trabalhado (configuráveis, em minutos). */
const LIMITES_5X2 = [['2026-12-15', 44], ['2027-12-15', 42]];
function cfgHoras5x2() {
  const c = getJSON('braun_horas_5x2', {});
  const n = function (v, p) { return (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 1440) ? v : p; };
  return { diaria: n(c.diaria, 480), sabado: n(c.sabado, 240), feriado: n(c.feriado, 480),
    limite: ['auto', '44', '42', '40'].indexOf(c.limite) > -1 ? c.limite : 'auto' };
}
function isoLocal5x2(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function limiteDiaH5x2(d, cfg) {
  if (cfg.limite !== 'auto') return Number(cfg.limite);
  const iso = isoLocal5x2(d);
  for (let i = 0; i < LIMITES_5X2.length; i++) if (iso <= LIMITES_5X2[i][0]) return LIMITES_5X2[i][1];
  return 40;
}
function segundaDe5x2(dt) { const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
function fmtH5x2(min) { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h + 'h' + (m ? String(m).padStart(2, '0') : ''); }
function fmtDM5x2(d) { return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); }
function semana5x2(dt) {
  const cfg = cfgHoras5x2(), seg = segundaDe5x2(dt);
  let min = 0, lim = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + i);
    lim += limiteDiaH5x2(d, cfg) / 7;
    if (isFerias(d)) continue;
    const r = check5x2(d);
    if (r.trab) min += r.sabado ? cfg.sabado : (r.feriadoTrab ? cfg.feriado : cfg.diaria);
  }
  const limMin = Math.round(lim * 60);
  return { seg: seg, dom: new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 6), min: min, limMin: limMin, extra: Math.max(0, min - limMin) };
}
function rotuloSemanaDiv(dt) {
  const t = getWeekNumberCached(dt);
  if (currentRegion === '5x2') {
    const s = semana5x2(dt);
    if (s.extra > 0) return '<div class="dia-label-w ext" title="Semana com ' + fmtH5x2(s.extra) + ' de hora extra" aria-label="Semana ' + t + ', ' + fmtH5x2(s.extra) + ' de hora extra">' + t + '</div>';
  }
  return '<div class="dia-label-w">' + t + '</div>';
}

function chaveMes5x2(dt) { return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0'); }
function isSabadoMarcado5x2(dt) {
  const lista = getSabados5x2()[chaveMes5x2(dt)];
  return Array.isArray(lista) && lista.indexOf(dt.getDate()) > -1;
}
function check5x2(dt) {
  const k = '5x2_' + dt.getFullYear() + '_' + dt.getMonth() + '_' + dt.getDate();
  let v = _escalaCache.get(k); if (v !== undefined) return v;
  const dow = dt.getDay();
  let trab = false, sabado = false, feriadoTrab = false;
  if (dow >= 1 && dow <= 5) {
    const mmdd = String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
    const fer = getFeriados(dt.getFullYear())[mmdd];
    if (fer) { trab = isFeriadoTrabalhado5x2(dt); feriadoTrab = trab; } else trab = true;
  } else if (dow === 6) {
    sabado = isSabadoMarcado5x2(dt); trab = sabado;
  }
  v = { trab: trab, sabado: sabado, feriadoTrab: feriadoTrab };
  _escalaCache.set(k, v); return v;
}
function isTrabalhando(dt, r, t) {
  if (r === 'BR') return checkBR(dt, t).trab;
  if (r === '1x1') return check1x1(dt, t).trab;
  if (r === '5x2') return check5x2(dt).trab;
  return checkMnt(dt, t).trab;
}
function isFerias(dt) {
  const r = getFeriasRange();
  if (!r.inicio || !r.fim) return false;
  const d = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  return d >= new Date(r.inicio + 'T00:00:00').getTime() && d <= new Date(r.fim + 'T00:00:00').getTime();
}
function getDataRetorno() {
  const range = getFeriasRange();
  if (!range.fim) return null;
  const fim = new Date(range.fim + 'T00:00:00');
  const d = new Date(fim.getTime());
  for (let i = 0; i < 30; i++) {
    d.setDate(d.getDate() + 1);
    if (isTrabalhando(d, currentRegion, currentTurma)) return new Date(d.getTime());
  }
  return null;
}
function diaDaSemanaPorExtenso(d) {
  return ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'][d.getDay()];
}
function formatarTurmaParaVoz(t) {
  if (!t) return '';
  if (t === '1x1A') return '1x1 manhã equipe A';
  if (t === '1x1B') return '1x1 manhã equipe B';
  if (t === '1x1C') return '1x1 noite equipe A';
  if (t === '1x1D') return '1x1 noite equipe B';
  if (t === '5x2') return 'MEDICAL';
  if (t.length !== 2) return t;
  return t.split('').join(' e ');
}
function nomeRegiao(r) {
  if (r === 'BR') return 'ECOFLAC';
  if (r === '1x1') return '1x1';
  if (r === '5x2') return 'MEDICAL';
  return 'MANUTENÇÃO';
}

/* ============================================================
   10) RELÓGIO + CONTADOR DE FÉRIAS
   ============================================================ */
let clockInterval = null;
function startClock() {
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = setInterval(function () { if (document.visibilityState === 'visible') tick(); }, 1000);
}
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden') { if (clockInterval) clearInterval(clockInterval); }
  else { startClock(); tick(); }
});
function modoFeriados() { return getStorageValue('braun_minimal_greeting') === 'true'; }
function aplicarModoFeriados() {
  const on = modoFeriados();
  document.documentElement.classList.toggle('modo-feriados', on);
  const sub = document.querySelector('[data-action="open-stats"] .drawer-item-sub');
  if (sub) sub.textContent = on ? 'Feriados do ano' : 'Dias trabalhados e folgas';
}
function feriadoDeHoje(now) { return getFeriados(now.getFullYear())[String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0')] || ''; }
function tick() {
  const now = new Date();
  const bc = document.getElementById('big-clock');
  if (bc) bc.innerText = now.toLocaleTimeString('pt-BR');
  const msg = document.getElementById('status-msg');
  if (msg) {
    if (getStorageValue('braun_minimal_greeting') === 'true') {
      const h = now.getHours();
      let s;
      if (h >= 5 && h < 12) s = 'BOM DIA';
      else if (h >= 12 && h < 18) s = 'BOA TARDE';
      else s = 'BOA NOITE';
      const fh = feriadoDeHoje(now);
      if (fh) { msg.innerText = 'FERIADO · ' + fh; msg.style.color = 'var(--accent-txt)'; }
      else { msg.innerText = s; msg.style.color = 'var(--primary)'; }
    } else if (isFerias(now)) {
      msg.innerText = 'EM FÉRIAS \u2708\uFE0F'; msg.style.color = 'var(--accent-txt)';
    } else {
      const trab = isTrabalhando(now, currentRegion, currentTurma);
      if (currentRegion === '1x1' && trab) {
        msg.innerText = isTurnoNoite1x1(currentTurma) ? 'TRABALHANDO (NOITE)' : 'TRABALHANDO (MANHÃ)';
      } else {
        msg.innerText = trab ? translations[currentRegion].statusTrab : translations[currentRegion].statusFolga;
      }
      msg.style.color = trab ? 'var(--accent-txt)' : 'var(--primary)';
    }
  }
  atualizarContadorFerias();
}
function atualizarContadorFerias() {
  const el = document.getElementById('dias-ferias');
  if (!el) return;
  const range = getFeriasRange();
  if (!range.inicio || !range.fim) { el.style.display = 'none'; return; }
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const inicio = new Date(range.inicio + 'T00:00:00');
  const fim = new Date(range.fim + 'T00:00:00');
  if (hoje < inicio) {
    const dias = Math.round((inicio - hoje) / 86400000);
    el.innerText = dias === 1 ? '🏖️ Suas férias começam amanhã!' : '🏖️ Faltam ' + dias + ' dias para suas férias';
    el.style.display = 'inline-flex';
  } else if (hoje >= inicio && hoje <= fim) {
    const rest = Math.round((fim - hoje) / 86400000);
    el.innerText = rest === 0 ? '🏖️ Último dia de férias' : '🏖️ Férias em andamento · ' + rest + ' dia' + (rest > 1 ? 's' : '') + ' restante' + (rest > 1 ? 's' : '');
    el.style.display = 'inline-flex';
  } else { el.style.display = 'none'; }
}

/* ============================================================
   11) PWA
   ============================================================ */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault(); deferredPrompt = e;
  const btn = document.getElementById('install-button');
  if (btn) btn.style.display = 'flex';
});
function installPWA() {
  if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; const b = document.getElementById('install-button'); if (b) b.style.display = 'none'; }
}
function mostrarBannerAtualizacao() { const b = document.getElementById('update-banner'); if (b) b.classList.add('show'); }
function dispensarAtualizacao() { const b = document.getElementById('update-banner'); if (b) b.classList.remove('show'); }
function aplicarAtualizacao() {
  if (navigator.serviceWorker) { navigator.serviceWorker.getRegistration().then(function (reg) { if (reg && reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' }); }); }
  setTimeout(function () { window.location.reload(); }, 400);
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'SW_UPDATED') mostrarBannerAtualizacao(); });
}
function mostrarBannerQuandoLivre() {
  const w = document.getElementById('welcomeScreen');
  const aberta = (w && w.style.display === 'flex' && !w.classList.contains('hide'));
  if (aberta) { setTimeout(mostrarBannerQuandoLivre, 400); return; }
  mostrarBannerAtualizacao();
}
if (getStorageValue('braun_update_pending') === 'true') {
  window.addEventListener('load', function () {
    setTimeout(function () { mostrarBannerQuandoLivre(); removeStorageValue('braun_update_pending'); }, 1500);
  });
}

/* ============================================================
   12) REGIÃO / BADGE / LEGENDA
   ============================================================ */
function atualizarBadgeTurma() {
  const tl = getStorageValue('braun_turma_perfil') || 'A';
  const bt = document.getElementById('turmaBadgeText'); if (!bt) return;
  if (tl.indexOf('1x1') === 0) {
    const turno = (tl === '1x1A' || tl === '1x1B') ? 'M' : 'N';
    const eq = (tl === '1x1A' || tl === '1x1C') ? 'A' : 'B';
    bt.innerText = '1x1 ' + turno + ' ' + eq;
  } else if (tl === '5x2') { bt.innerText = 'MEDICAL'; }
  else { bt.innerText = 'Turma ' + tl; }
}
function atualizarLegenda1x1() {
  const b = document.querySelector('.sticky-header-block'); if (!b) return;
  b.classList.remove('com-legenda');
}
function setRegion(r) {
  currentRegion = r; setStorageValue('braun_last_region', r);
  document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); t.setAttribute('aria-selected', 'false'); });
  const at = document.getElementById('tab-' + r);
  if (at) { at.classList.add('active'); at.setAttribute('aria-selected', 'true'); }
  if (r === '5x2') { currentTurma = '5x2'; }
  else if (r === '1x1') { currentTurma = getStorageValue('braun_turma_1x1') || '1x1A'; setStorageValue('braun_turma_1x1', currentTurma); }
  else { currentTurma = getStorageValue('braun_turma_' + r) || (r === 'BR' ? 'AC' : 'EG'); }
  _escalaCache.clear();
  atualizarLegenda1x1();
  gerarCalendario();
  tick();
  scrollParaMes(mesAtualVisivel, anoAtualVisivel);
}

/* ============================================================
   13) BANNER DE AVISOS (com countdown de férias)
   ============================================================ */
function atualizarBannerAvisos() {
  const banner = document.getElementById('banner-avisos');
  const content = document.getElementById('bannerContent');
  const mesNav = document.getElementById('mesNav');
  if (!banner || !content || !mesNav) return;

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const items = [];

  // Countdown de férias (em destaque, primeiro item)
  const range = getFeriasRange();
  if (range.inicio && range.fim) {
    const inicio = new Date(range.inicio + 'T00:00:00');
    const fim = new Date(range.fim + 'T00:00:00');
    if (hoje < inicio) {
      const dias = Math.round((inicio - hoje) / 86400000);
      if (dias === 1) items.push({ icon: 'beach_access', texto: 'Suas férias começam AMANHÃ!', destaque: true });
      else items.push({ icon: 'beach_access', texto: 'Faltam ' + dias + ' dias para suas férias', destaque: true });
    } else if (hoje >= inicio && hoje <= fim) {
      const rest = Math.round((fim - hoje) / 86400000);
      if (rest === 0) items.push({ icon: 'beach_access', texto: 'Último dia de férias', destaque: true });
      else items.push({ icon: 'beach_access', texto: 'Férias em andamento · ' + rest + ' dia' + (rest > 1 ? 's' : '') + ' restante' + (rest > 1 ? 's' : ''), destaque: true });
    }
  }

  // Notas futuras
  const logs = getJSON('logs_v26', {});
  Object.keys(logs)
    .filter(function (iso) {
      const d = new Date(iso + 'T00:00:00');
      return d >= hoje && logs[iso] && logs[iso].trim() !== '';
    })
    .sort()
    .forEach(function (iso) {
      const p = iso.split('-');
      items.push({ icon: 'event', texto: p[2] + '/' + p[1] + ' — ' + logs[iso], destaque: false });
    });

  if (items.length === 0) {
    banner.classList.remove('show');
    mesNav.classList.add('sem-banner');
    return;
  }

  let html = '';
  items.forEach(function (item) {
    const styleInner = item.destaque
      ? 'background:rgba(255,255,255,0.22);padding:4px 14px;border-radius:20px;font-weight:900;letter-spacing:0.3px;'
      : '';
    html += '<span class="banner-item">' +
            '<span class="material-symbols-outlined" style="font-variation-settings:\'FILL\' 1;">' + item.icon + '</span>' +
            '<span style="' + styleInner + '">' + escapeHtml(item.texto) + '</span>' +
            '</span>';
  });

  content.innerHTML = html;
  banner.classList.add('show');
  mesNav.classList.remove('sem-banner');
  content.style.animation = 'none';
  void content.offsetWidth;
  content.style.animation = '';
}

/* ============================================================
   14) CALENDÁRIO
   ============================================================ */
let calendarioGeracao = 0;
function proximoFeriado() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  for (let i = 1; i <= 400; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + i);
    const f = getFeriados(d.getFullYear())[String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')];
    if (f) return { data: d, nome: f, dias: i };
  }
  return null;
}
function legendaCalendario() {
  if (modoFeriados()) {
    return '<div class="mes-legenda" aria-hidden="true">' +
      '<span><i class="leg-sw hoje-sw"></i>Hoje</span>' +
      '<span><i class="leg-sw leg-fer-sw"></i>Feriado</span>' +
      '<span><i class="leg-sw leg-fds-sw"></i>Fim de semana</span>' +
      '<span><i class="leg-sw ferias-sw"></i>Férias</span>' +
      '<span><i class="leg-nota"></i>Anotação</span></div>';
  }
  const t = currentTurma; let trabCls, folgaCls, trabTxt = 'Trabalho';
  if (currentRegion === 'BR') { trabCls = t === 'AC' ? 'AMARELO' : 'VERDE'; folgaCls = t === 'AC' ? 'VERDE' : 'AMARELO'; }
  else if (currentRegion === '1x1') { const n = isTurnoNoite1x1(t); trabCls = n ? 'ROXO' : 'LARANJA'; folgaCls = 'VERDE'; trabTxt = n ? 'Trabalho (noite)' : 'Trabalho (manhã)'; }
  else if (currentRegion === '5x2') { trabCls = 'ROSA'; folgaCls = 'VERDE'; trabTxt = 'Trabalho (sáb./feriado com borda)'; }
  else { trabCls = t === 'EG' ? 'AZUL' : 'VERDE'; folgaCls = t === 'EG' ? 'VERDE' : 'AZUL'; }
  return '<div class="mes-legenda" aria-hidden="true">' +
    '<span><i class="leg-sw ' + trabCls + ' TRABALHO"></i>' + trabTxt + '</span>' +
    '<span><i class="leg-sw ' + folgaCls + '"></i>Folga</span>' +
    '<span><i class="leg-sw hoje-sw"></i>Hoje</span>' +
    '<span><i class="leg-sw ferias-sw"></i>Férias</span>' +
    '<span><b class="leg-fer">Feriado</b></span>' +
    '<span><i class="leg-nota"></i>Anotação</span></div>';
}
function gerarCalendario() {
  const box = document.getElementById('calendario-box');
  box.innerHTML = '';
  const mg = ++calendarioGeracao;
  let cm = 0; const total = 12; const ano = anoAtualVisivel;
  const leg = legendaCalendario();
  const modo = modoFeriados();
  function next() {
    if (mg !== calendarioGeracao) return;
    if (cm >= total) { setTimeout(function () { if (mg !== calendarioGeracao) return; scrollParaMes(mesAtualVisivel, anoAtualVisivel); }, 100); return; }
    const m = cm, t = currentTurma, fer = getFeriados(ano), lang = translations[currentRegion];
    const logs = getJSON('logs_v26', {});
    const hojeStr = new Date().toDateString();
    const dtM = new Date(ano, m, 1);
    const nomeM = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(dtM);
    const container = document.createElement('div');
    container.className = 'mes-container' + ((m === 11 && document.documentElement.classList.contains('natal')) ? ' mes-natal' : '');
    container.dataset.mes = m; container.dataset.ano = ano;
    container.setAttribute('role', 'group'); container.setAttribute('aria-label', nomeM + ' de ' + ano);
    let cT = 0, cF = 0, cFer = 0, cFe = 0;
    let hF = '<div class="mes-face mes-front"><div style="display:flex;justify-content:space-between;align-items:center;margin:5px 10px 0 10px;"><span style="color:var(--primary);font-weight:800;text-transform:capitalize;font-size:1.1em;">' + nomeM + '</span><span style="color:var(--primary);font-weight:800;font-size:1.1em;">' + ano + '</span></div><div class="mes-resumo">%%RESUMO%%</div><div class="grid"><div class="dia-label">Sem</div>' + lang.days.map(function (s) { return '<div class="dia-label">' + s + '</div>'; }).join('');
    let hB = '<div class="mes-face mes-back"><div style="display:flex;justify-content:space-between;align-items:center;margin:5px 10px 0 10px;"><span style="font-weight:800;text-transform:capitalize;font-size:1.1em;">' + nomeM + '</span><span style="font-weight:800;font-size:1.1em;">' + ano + '</span></div><div style="font-weight:800;border-bottom:1px solid rgba(255,255,255,0.3);padding-bottom:5px;margin-bottom:10px;">Eventos do mês</div>';
    let hasEv = false;
    const dataRetorno = getDataRetorno();
    const retornoStr = dataRetorno ? dataRetorno.toDateString() : '';
    const dnm = new Date(ano, m + 1, 0).getDate();
    const dsi = dtM.getDay();
    const esp = dsi === 0 ? 6 : dsi - 1;
    hF += rotuloSemanaDiv(dtM);
    for (let i = 0; i < esp; i++) hF += '<div></div>';
    let col = esp;
    for (let d = 1; d <= dnm; d++) {
      const at = new Date(ano, m, d);
      const isoS = String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const isoF = ano + '-' + isoS;
      const f = fer[isoS], nt = logs[isoF];
      if (col === 7) { col = 0; hF += rotuloSemanaDiv(at); }
      let cls = 'dia '; let sh = '';
      if (currentRegion === 'BR') {
        const r = checkBR(at, t);
        cls += (r.isA ? 'AMARELO ' : 'VERDE ') + (r.trab ? 'TRABALHO ' : 'FOLGA ');
        sh = r.trab ? 'trabalhando' : 'de folga';
      } else if (currentRegion === '5x2') {
        const r5 = check5x2(at);
        if (r5.trab) { cls += 'ROSA TRABALHO ' + ((r5.sabado || r5.feriadoTrab) ? 'SABTRAB ' : ''); sh = r5.sabado ? 'trabalhando no sábado' : (r5.feriadoTrab ? 'trabalhando no feriado' : 'trabalhando'); }
        else { cls += 'VERDE FOLGA '; sh = 'de folga'; }
      } else if (currentRegion === '1x1') {
        const r = check1x1(at, t); const n = isTurnoNoite1x1(t);
        if (r.trab) { cls += (n ? 'ROXO ' : 'LARANJA ') + 'TRABALHO '; sh = n ? 'trabalhando no turno da noite' : 'trabalhando no turno da manhã'; }
        else { cls += 'VERDE FOLGA '; sh = 'de folga'; }
      } else {
        const mnt = checkMnt(at, t);
        cls += (mnt.isEG ? 'AZUL ' : 'VERDE ') + (mnt.trab ? 'TRABALHO ' : 'FOLGA ');
        sh = mnt.trab ? 'trabalhando' : 'de folga';
      }
      const trabDia = cls.indexOf('TRABALHO') > -1;
      if (trabDia) cT++; else cF++;
      if (modo) { cls = 'dia NEUTRO ' + ((at.getDay() === 0 || at.getDay() === 6) ? 'FDS ' : 'UTIL '); sh = ''; }
      if (f) { cFer++; cls += 'FERIADO '; }
      if (m === 11 && d === 25 && document.documentElement.classList.contains('natal')) cls += 'NATAL25 ';
      if (hojeStr === at.toDateString()) cls += 'hoje ';
      if (nt) cls += 'HAS_NOTE ';
      if (isFerias(at)) { cls += 'FERIAS '; sh = 'em férias'; cFe++; }
      const isRetorno = (!modo && retornoStr && at.toDateString() === retornoStr);
      if (isRetorno) { cls += 'RETORNO '; sh = 'primeiro dia de retorno ao trabalho'; }
      if (f || nt || isRetorno) {
        hasEv = true;
        let evLine = '<div style="font-size:0.9em;margin-bottom:8px;"><b>' + d + ':</b> ';
        const partes = [];
        if (f) partes.push(f);
        if (nt) partes.push('&#128221; ' + escapeHtml(nt));
        if (isRetorno) partes.push('&#128295; Retorno ao trabalho');
        evLine += partes.join(' · ');
        evLine += '</div>';
        hB += evLine;
      }
      const al = d + ' de ' + nomeM + ' de ' + ano + (sh ? ', ' + sh : '') + (f ? ', feriado: ' + f : '') + (nt ? ', com anotação' : '') + '. Toque para ver detalhes.';
      hF += '<div class="' + cls.trim() + '" data-iso="' + isoF + '" role="button" tabindex="0" aria-label="' + escapeHtml(al) + '">' + d + '</div>';
      col++;
    }
    // Selos "N trabalho / N folga / N feriado" removidos do resumo do mês (a pedido); ficam só os de férias e os do modo feriados
    const chips = (modo ? (cFer ? '<span class="mes-chip h"><b>' + cFer + '</b> feriado' + (cFer > 1 ? 's' : '') + '</span>' : '<span class="mes-chip"><b>0</b> feriados</span>') : '') +
      (cFe ? '<span class="mes-chip v"><b>' + cFe + '</b> férias</span>' : '') +
      (function () {
        const hj = new Date();
        if (!modo || ano !== hj.getFullYear() || m !== hj.getMonth()) return '';
        const p = proximoFeriado(); if (!p) return '';
        const dd = String(p.data.getDate()).padStart(2, '0') + '/' + String(p.data.getMonth() + 1).padStart(2, '0');
        return '<span class="mes-chip prox" title="' + escapeHtml(p.nome) + '">Próximo feriado: <b>' + dd + '</b> · ' + (p.dias === 1 ? 'amanhã' : 'em ' + p.dias + ' dias') + '</span>';
      })();
    hF = hF.replace('%%RESUMO%%', chips) + '</div>' + leg + '</div>';
    hB += (hasEv ? '' : '<div style="opacity:0.6;font-size:0.9em;">Sem registros.</div>') + '</div>';
    if (mg !== calendarioGeracao) return;
    container.innerHTML = '<div class="mes-inner">' + hF + hB + '</div>';
    box.appendChild(container);
    cm++;
    requestAnimationFrame(function () { if (mg !== calendarioGeracao) return; setTimeout(next, 0); });
  }
  next();
  atualizarTituloMes();
}
function bindCalendarioDelegation() {
  const box = document.getElementById('calendario-box');
  if (!box || box.dataset.bound === '1') return;
  box.dataset.bound = '1';
  function handleDia(el) { if (el.dataset.iso) openCard(el.dataset.iso); }
  box.addEventListener('click', function (e) {
    const dia = e.target.closest('.dia');
    if (dia) { e.stopPropagation(); handleDia(dia); return; }
    const face = e.target.closest('.mes-face');
    if (face && face.parentElement) face.parentElement.classList.toggle('flipped');
  });
  box.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const dia = e.target.closest('.dia');
    if (dia) { e.preventDefault(); handleDia(dia); return; }
    const face = e.target.closest('.mes-face');
    if (face && face.parentElement) { e.preventDefault(); face.parentElement.classList.toggle('flipped'); }
  });
}

/* ============================================================
   15) MODAIS
   ============================================================ */
function openCard(iso) {
  dataAtiva = iso;
  const logs = getJSON('logs_v26', {});
  const d = iso.split('-');
  document.getElementById('card-data').innerText = d[2] + '/' + d[1] + '/' + d[0];
  document.getElementById('noteInput').value = logs[iso] || '';
  const dtSel = new Date(d[0], d[1] - 1, d[2]);
  const yy = dtSel.getFullYear().toString().slice(-2);
  const ww = String(getWeekNumberCached(dtSel)).padStart(2, '0');
  let ds = dtSel.getDay(); ds = ds === 0 ? 7 : ds;
  document.getElementById('lote-display').innerText = yy + ww + ds;
  const sem = document.getElementById('card-dia-semana');
  if (sem) { const dn = diaDaSemanaPorExtenso(dtSel); sem.textContent = dn.charAt(0).toUpperCase() + dn.slice(1) + ' · lote sugerido e anotação deste dia.'; }
  atualizarBotaoSabado5x2(dtSel);
  atualizarBotaoFeriado5x2(dtSel);
  atualizarResumoSemana5x2(dtSel);
  focusModal('infoCard');
}
function atualizarBotaoSabado5x2(dtSel) {
  const box = document.getElementById('sab5x2-box'); if (!box) return;
  const mostrar = currentRegion === '5x2' && dtSel.getDay() === 6;
  box.style.display = mostrar ? 'block' : 'none';
  if (!mostrar) return;
  const on = isSabadoMarcado5x2(dtSel);
  const b = document.getElementById('sab5x2-btn');
  b.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + (on ? 'check_circle' : 'add_circle') + '</span>' +
    (on ? 'Trabalho neste sábado (tocar para desmarcar)' : 'Marcar como sábado trabalhado');
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  const lista = getSabados5x2()[chaveMes5x2(dtSel)];
  const n = Array.isArray(lista) ? lista.length : 0;
  const info = document.getElementById('sab5x2-info');
  const cota = cotaSabados5x2(dtSel), nf = qtdFeriadosTrab5x2(dtSel);
  if (info) info.textContent = n + ' de ' + cota + (cota === 1 ? ' sábado marcado' : ' sábados marcados') + ' neste mês' +
    (nf ? ' (' + nf + (nf === 1 ? ' feriado trabalhado substitui' : ' feriados trabalhados substituem') + ' sábado).' : '.');
}
function atualizarBotaoFeriado5x2(dtSel) {
  const box = document.getElementById('fer5x2-box'); if (!box) return;
  const nome = currentRegion === '5x2' ? nomeFeriadoUtil5x2(dtSel) : '';
  box.style.display = nome ? 'block' : 'none';
  if (!nome) return;
  const on = isFeriadoTrabalhado5x2(dtSel);
  const b = document.getElementById('fer5x2-btn');
  b.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">' + (on ? 'check_circle' : 'add_circle') + '</span>' +
    (on ? 'Feriado trabalhado (tocar para desmarcar)' : 'Marcar feriado como trabalhado');
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
  const info = document.getElementById('fer5x2-info');
  const cota = cotaSabados5x2(dtSel), l = getSabados5x2()[chaveMes5x2(dtSel)], ns = Array.isArray(l) ? l.length : 0;
  if (info) info.textContent = nome + '. Feriado trabalhado substitui um sábado: neste mês são ' + cota + (cota === 1 ? ' sábado' : ' sábados') + ' (' + ns + ' marcado' + (ns === 1 ? '' : 's') + ').';
}
function atualizarResumoSemana5x2(dtSel) {
  const el = document.getElementById('sem5x2-info'); if (!el) return;
  if (currentRegion !== '5x2') { el.style.display = 'none'; return; }
  const s = semana5x2(dtSel);
  el.style.display = 'block';
  el.textContent = 'Semana de ' + fmtDM5x2(s.seg) + ' a ' + fmtDM5x2(s.dom) + ': ' + fmtH5x2(s.min) + ' de ' + fmtH5x2(s.limMin) +
    (s.extra ? ' · ' + fmtH5x2(s.extra) + ' de hora extra.' : ' · sem hora extra.');
}
let horasMesRef = null;
function minParaHora5x2(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
function horaParaMin5x2(v, pad) { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); if (!m) return pad; const t = parseInt(m[1], 10) * 60 + parseInt(m[2], 10); return t <= 1440 ? t : pad; }
/* ---- Seletor de turma (Meu Perfil): cartões por área, alimentado pelo <select id="turmaPerfil"> (que fica oculto) ---- */
function montarPickerTurma() {
  const sel = document.getElementById('turmaPerfil'), box = document.getElementById('turmaPicker');
  if (!sel || !box || box.getAttribute('data-pronto')) return;
  box.setAttribute('data-pronto', '1');
  const icones = { 'ECOFLAC': 'factory', 'MANUTENÇÃO': 'engineering', '1x1': 'swap_horiz', 'MEDICAL': 'precision_manufacturing' };
  let h = '';
  sel.querySelectorAll('optgroup').forEach(function (g) {
    const nome = g.label;
    h += '<div class="tp-grupo"><div class="tp-titulo"><span class="pg-ico sm"><span class="material-symbols-outlined" aria-hidden="true">' + (icones[nome] || 'groups') + '</span></span><span>' + nome + '</span></div><div class="tp-grade">';
    g.querySelectorAll('option').forEach(function (o) {
      const v = o.value, t = o.textContent;
      const turno = t.indexOf('Manhã') > -1 ? 'Manhã' : (t.indexOf('Noite') > -1 ? 'Noite' : '');
      let rotulo, letra, ico = '', txt = '', larga = false;
      if (v === '5x2') { rotulo = 'Escala'; letra = 'Seg. a sex.'; ico = 'event_available'; txt = '+ sábados'; larga = true; }
      else if (/^[A-H]$/.test(v)) { rotulo = 'Turma'; letra = v; }
      else { rotulo = 'Equipe'; const me = /Equipe ([A-Z])/.exec(t); letra = me ? me[1] : v.slice(-1); }
      if (turno) { ico = turno === 'Manhã' ? 'light_mode' : 'dark_mode'; txt = turno; }
      h += '<button type="button" class="tp-chip' + (larga ? ' larga' : '') + '" role="radio" aria-checked="false" data-valor="' + v + '" aria-label="' + t + '">' +
        '<span class="tp-rotulo">' + rotulo + '</span><b class="tp-letra">' + letra + '</b>' +
        '<span class="tp-turno"><span class="material-symbols-outlined" aria-hidden="true">' + ico + '</span>' + txt + '</span>' +
        '<span class="material-symbols-outlined tp-check" aria-hidden="true">check_circle</span></button>';
    });
    h += '</div></div>';
  });
  box.innerHTML = h;
  box.addEventListener('click', function (e) {
    const b = e.target.closest('.tp-chip'); if (!b) return;
    sel.value = b.getAttribute('data-valor');
    sincronizarPickerTurma();
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
function sincronizarPickerTurma() {
  const sel = document.getElementById('turmaPerfil'), box = document.getElementById('turmaPicker'), res = document.getElementById('tpResumo');
  if (!sel || !box) return;
  box.querySelectorAll('.tp-chip').forEach(function (b) {
    const on = b.getAttribute('data-valor') === sel.value;
    b.classList.toggle('sel', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  if (res) {
    const o = sel.options[sel.selectedIndex];
    res.innerHTML = o ? '<span class="material-symbols-outlined" aria-hidden="true">check_circle</span><span>' + o.textContent + '</span>' : '';
  }
}
function montarHoras5x2(id) {
  const box = document.getElementById(id); if (!box || box.firstChild) return;
  let t = '<select class="pg-input" aria-label="Horas">';
  for (let i = 0; i <= 12; i++) t += '<option value="' + i + '">' + i + '</option>';
  t += '</select><span>h</span><select class="pg-input" aria-label="Minutos">';
  for (let i = 0; i < 60; i++) t += '<option value="' + i + '">' + String(i).padStart(2, '0') + '</option>';
  box.innerHTML = t + '</select><span>min</span>';
}
function setHoras5x2(id, min) {
  montarHoras5x2(id);
  const s = document.getElementById(id).querySelectorAll('select');
  s[0].value = String(Math.min(12, Math.floor(min / 60))); s[1].value = String(min % 60);
}
function getHoras5x2(id, pad) {
  const box = document.getElementById(id), s = box ? box.querySelectorAll('select') : [];
  if (s.length < 2) return pad;
  return parseInt(s[0].value, 10) * 60 + parseInt(s[1].value, 10);
}
function openHoras5x2() {
  const c = cfgHoras5x2();
  setHoras5x2('horasDiaria', c.diaria);
  setHoras5x2('horasSabado', c.sabado);
  setHoras5x2('horasFeriado', c.feriado);
  document.getElementById('horasLimite').value = c.limite;
  const hj = new Date(); horasMesRef = new Date(hj.getFullYear(), hj.getMonth(), 1);
  renderHoras5x2();
  document.getElementById('configCard').classList.remove('show');
  focusModal('horasCard');
}
function renderHoras5x2() {
  const ref = horasMesRef || new Date(), ano = ref.getFullYear(), m = ref.getMonth();
  const nomeMes = ref.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  document.getElementById('horasMesTitulo').textContent = nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1) + ' · semanas que terminam no mês';
  const fim = new Date(ano, m + 1, 0);
  let seg = segundaDe5x2(new Date(ano, m, 1)), rows = '', tMin = 0, tExtra = 0;
  while (seg <= fim) {
    const dom = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 6);
    if (dom.getFullYear() === ano && dom.getMonth() === m) {
      const s = semana5x2(seg); tMin += s.min; tExtra += s.extra;
      rows += '<div class="stat-fer"><span class="stat-fer-data">' + fmtDM5x2(s.seg) + '–' + fmtDM5x2(s.dom) + '</span><span class="stat-fer-nome">' +
        fmtH5x2(s.min) + ' de ' + fmtH5x2(s.limMin) + '</span><span class="chip ' + (s.extra ? 'roxo' : 'verde') + '">' + (s.extra ? '+' + fmtH5x2(s.extra) : 'Sem extra') + '</span></div>';
    }
    seg = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 7);
  }
  document.getElementById('horasResumo').innerHTML =
    '<div class="ct-stats dois"><div class="ct-stat roxo"><b>' + fmtH5x2(tMin) + '</b><span>Horas nas semanas</span></div><div class="ct-stat verde"><b>' + fmtH5x2(tExtra) + '</b><span>Horas extras</span></div></div>' +
    (rows ? '<div class="pg-card stat-feriados">' + rows + '</div>' : '');
}
function horasMesAnt5x2() { horasMesRef = new Date(horasMesRef.getFullYear(), horasMesRef.getMonth() - 1, 1); renderHoras5x2(); }
function horasMesProx5x2() { horasMesRef = new Date(horasMesRef.getFullYear(), horasMesRef.getMonth() + 1, 1); renderHoras5x2(); }
function salvarHoras5x2() {
  const cfg = {
    diaria: getHoras5x2('horasDiaria', 480),
    sabado: getHoras5x2('horasSabado', 240),
    feriado: getHoras5x2('horasFeriado', 480),
    limite: document.getElementById('horasLimite').value
  };
  setStorageValue('braun_horas_5x2', JSON.stringify(cfg));
  renderHoras5x2(); gerarCalendario();
  toast(cfg.diaria > 480 ? 'Salvo. Atenção: o limite diário é de 8h, salvo compensação por acordo.' : 'Horas salvas.', 'sucesso', cfg.diaria > 480 ? 5000 : undefined);
}
function toggleFeriado5x2() {
  if (currentRegion !== '5x2' || !dataAtiva) return;
  const p = dataAtiva.split('-');
  const dia = parseInt(p[2], 10);
  const dt = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, dia);
  if (!nomeFeriadoUtil5x2(dt)) return;
  const mapa = getFeriadosTrab5x2(), k = chaveMes5x2(dt);
  const lista = Array.isArray(mapa[k]) ? mapa[k].slice() : [];
  const i = lista.indexOf(dia);
  let msg;
  if (i > -1) { lista.splice(i, 1); msg = 'Feriado desmarcado (folga).'; }
  else { lista.push(dia); lista.sort(function (x, y) { return x - y; }); msg = 'Feriado marcado como trabalhado.'; }
  if (lista.length) mapa[k] = lista; else delete mapa[k];
  setStorageValue('braun_feriados_trab_5x2', JSON.stringify(mapa));
  _escalaCache.clear(); cachedStats = {};
  const cota = cotaSabados5x2(dt), ls = getSabados5x2()[k], ns = Array.isArray(ls) ? ls.length : 0;
  if (i === -1 && ns > cota) msg += ' Atenção: você tem ' + ns + ' sábados marcados e a cota do mês agora é ' + cota + '.';
  closeAllModals(); gerarCalendario(); tick();
  toast(msg, 'sucesso', ns > cota && i === -1 ? 5000 : undefined);
}
function toggleSabado5x2() {
  if (currentRegion !== '5x2' || !dataAtiva) return;
  const p = dataAtiva.split('-');
  const dia = parseInt(p[2], 10);
  const dt = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, dia);
  if (dt.getDay() !== 6) return;
  const mapa = getSabados5x2(), k = chaveMes5x2(dt);
  const lista = Array.isArray(mapa[k]) ? mapa[k].slice() : [];
  const i = lista.indexOf(dia);
  let msg;
  if (i > -1) { lista.splice(i, 1); msg = 'Sábado desmarcado.'; }
  else {
    lista.push(dia); lista.sort(function (x, y) { return x - y; });
    const cota = cotaSabados5x2(dt);
    msg = lista.length > cota ? 'Sábado marcado. Atenção: já são ' + lista.length + ' e a cota do mês é ' + cota + (cota < 2 ? ' (feriado trabalhado).' : '.') : 'Sábado marcado como trabalhado.';
  }
  if (lista.length) mapa[k] = lista; else delete mapa[k];
  setStorageValue('braun_sabados_5x2', JSON.stringify(mapa));
  _escalaCache.clear(); cachedStats = {};
  closeAllModals(); gerarCalendario(); tick();
  toast(msg, 'sucesso');
}
function copyLote() {
  const disp = document.getElementById('lote-display');
  const lote = disp.innerText, orig = lote;
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(lote).catch(function () {});
  else {
    const ta = document.createElement('textarea');
    ta.value = lote; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }
  disp.innerText = 'COPIADO!';
  toast('Lote copiado.', 'sucesso', 2000);
  setTimeout(function () { disp.innerText = orig; }, 1000);
}
function saveNota() {
  const log = document.getElementById('noteInput').value;
  const logs = getJSON('logs_v26', {});
  if (log.trim() === '') delete logs[dataAtiva]; else logs[dataAtiva] = log.trim();
  setStorageValue('logs_v26', JSON.stringify(logs));
  closeAllModals(); gerarCalendario(); atualizarBannerAvisos();
  toast('Anotação salva.', 'sucesso');
}
function openHamburger() {
  document.getElementById('hamburgerDrawer').classList.add('open');
  document.getElementById('drawerOverlay').classList.add('show');
  const mb = document.getElementById('menuButton'); if (mb) mb.setAttribute('aria-expanded', 'true');
  setTimeout(function () { const c = document.querySelector('#hamburgerDrawer .drawer-close-btn'); if (c) c.focus(); }, 100);
}
function closeHamburger() {
  document.getElementById('hamburgerDrawer').classList.remove('open');
  document.getElementById('drawerOverlay').classList.remove('show');
  const mb = document.getElementById('menuButton'); if (mb) mb.setAttribute('aria-expanded', 'false'); if (mb) mb.focus();
}
function openRamais() { focusModal('ramaisCard'); }
function normalizarBusca(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function prepararRamais() {
  const card = document.getElementById('ramaisCard'); if (!card) return;
  const secoes = card.querySelectorAll('.ramal-secao');
  function contar() {
    secoes.forEach(function (sec) {
      let n = 0, el = sec.nextElementSibling;
      while (el && !el.classList.contains('ramal-secao')) {
        if (el.classList.contains('ramal-item') && el.style.display !== 'none') n++;
        el = el.nextElementSibling;
      }
      const q = sec.querySelector('.ramal-qtd'); if (q) q.textContent = n;
      sec.style.display = n ? '' : 'none';
    });
  }
  const inp = document.getElementById('ramaisBusca');
  if (inp) inp.addEventListener('input', function () {
    const t = normalizarBusca(inp.value.trim());
    let total = 0;
    card.querySelectorAll('.ramal-item').forEach(function (it) {
      const ok = !t || normalizarBusca(it.textContent).indexOf(t) > -1;
      it.style.display = ok ? '' : 'none'; if (ok) total++;
    });
    contar();
    const v = document.getElementById('ramaisVazio'); if (v) v.classList.toggle('ct-oculto', total > 0);
  });
  contar();
}
function openPrivacy() { focusModal('privacyCard'); }
function openMeuPerfil() {
  closeHamburger();
  document.getElementById('nomePerfil').value = getStorageValue('braun_nome_completo') || '';
  document.getElementById('matriculaPerfil').value = getStorageValue('braun_matricula') || '';
  document.getElementById('turmaPerfil').value = getStorageValue('braun_turma_perfil') || 'A';
  montarPickerTurma(); sincronizarPickerTurma();
  document.getElementById('anoPerfil').value = getStorageValue('braun_ano') || '2026';
  document.getElementById('setorPerfil').value = getStorageValue('braun_setor') || '';
  focusModal('meuPerfilCard');
}
function openColaboradorDoMes() {
  closeHamburger();
  const regVoto = getJSON('braun_voto_mes', {});
  if (regVoto.voted && regVoto.m === votoMesAtual()) {   // voto já registrado no servidor: acesso fechado até o mês seguinte
    toast('Seu voto de ' + MESES_PT[new Date().getMonth()] + ' já está registrado. A votação libera em ' + votoLiberaEm() + '.', 'aviso', 5000);
    return;
  }
  preencherDadosModais();
  const vn = document.getElementById('votoNome');
  if (vn) vn.value = '';
  atualizarEstadoVoto();
  votoSincronizar();
  focusModal('colaboradorDoMesCard');
}
function openMeusPedidos() { closeHamburger(); preencherDadosModais(); limparPedido(); focusModal('meusPedidosCard'); }
function openConfig() {
  const tgMin = document.getElementById('minimalGreetingToggle');
  const tgVoz = document.getElementById('voiceResponseToggle');
  if (tgMin) tgMin.checked = getStorageValue('braun_minimal_greeting') === 'true';
  if (tgVoz) tgVoz.checked = getStorageValue('braun_voice_response') !== 'false';
  atualizarUIVoz();
  focusModal('configCard');
}
function openFerias() {
  document.getElementById('feriasInicio').value = getStorageValue('braun_ferias_inicio') || '';
  document.getElementById('feriasFim').value = getStorageValue('braun_ferias_fim') || '';
  document.getElementById('feriasDuracao').value = '30';
  document.getElementById('sugestoesFerias').innerHTML = '';
  popularMesesFerias();
  document.getElementById('configCard').classList.remove('show');
  focusModal('feriasCard');
}
function openStats() {
  const ano = parseInt(currentAno), turma = currentTurma;
  const lead = document.getElementById('statsLead');
  if (lead && modoFeriados()) lead.textContent = 'Feriados de ' + ano;
  else if (lead) { const tf = formatarTurmaParaVoz(turma); lead.textContent = 'Ano ' + ano + ' · ' + ((currentRegion === '1x1' || currentRegion === '5x2') ? 'Escala ' + tf : nomeRegiao(currentRegion) + ' · Turmas ' + tf); }
  const modoF = modoFeriados();
  const ck = ano + '_' + turma + '_' + currentRegion + (modoF ? '_f' : '');
  if (cachedStats[ck]) { document.getElementById('stats-content').innerHTML = cachedStats[ck]; document.getElementById('configCard').classList.remove('show'); focusModal('statsCard'); return; }
  const feriados = getFeriados(ano);
  let dt = 0, df = 0, ft = 0, ff = 0; const lista = [];
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= new Date(ano, m + 1, 0).getDate(); d++) {
      const dTeste = new Date(ano, m, d);
      const isoS = String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
      const res = isTrabalhando(dTeste, currentRegion, turma);
      if (res) dt++; else df++;
      if (feriados[isoS]) {
        if (res) ft++; else ff++;
        lista.push({ data: String(d).padStart(2, '0') + '/' + String(m + 1).padStart(2, '0'), nome: feriados[isoS], trab: res, dow: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][dTeste.getDay()], dt: dTeste });
      }
    }
  }
  const pct = Math.round((dt / (dt + df)) * 100);
  const htmlNormal =
    '<div class="ct-stats dois"><div class="ct-stat roxo"><b>' + dt + '</b><span>Dias trabalhados</span></div><div class="ct-stat verde"><b>' + df + '</b><span>Dias de folga</span></div></div>' +
    '<div class="ct-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Proporção de dias trabalhados"><i style="width:' + pct + '%;background:var(--accent)"></i></div>' +
    '<div class="stat-legenda">' + pct + '% do ano trabalhando · ' + (100 - pct) + '% de folga</div>' +
    '<div class="pg-secao ic"><span class="pg-ico sm"><span class="material-symbols-outlined" aria-hidden="true">event</span></span><span>Feriados</span></div>' +
    '<div class="ct-stats dois"><div class="ct-stat roxo"><b>' + ft + '</b><span>Trabalhados</span></div><div class="ct-stat verde"><b>' + ff + '</b><span>De folga</span></div></div>' +
    (lista.length ? '<div class="pg-card stat-feriados">' + lista.map(function (f) {
      return '<div class="stat-fer"><span class="stat-fer-data">' + f.data + '</span><span class="stat-fer-nome">' + f.nome + '</span><span class="chip ' + (f.trab ? 'roxo' : 'verde') + '">' + (f.trab ? 'Trabalha' : 'Folga') + '</span></div>';
    }).join('') + '</div>' : '');
  const hojeS = new Date(); hojeS.setHours(0, 0, 0, 0);
  const prox = lista.filter(function (f) { return f.dt >= hojeS; })[0];
  const htmlFer =
    '<div class="ct-stats dois"><div class="ct-stat roxo"><b>' + lista.length + '</b><span>Feriados no ano</span></div><div class="ct-stat verde"><b>' + (prox ? prox.data : '—') + '</b><span>Próximo feriado</span></div></div>' +
    '<div class="pg-secao ic"><span class="pg-ico sm"><span class="material-symbols-outlined" aria-hidden="true">event</span></span><span>Feriados de ' + ano + '</span></div>' +
    (lista.length ? '<div class="pg-card stat-feriados">' + lista.map(function (f) {
      return '<div class="stat-fer"><span class="stat-fer-data">' + f.data + '</span><span class="stat-fer-nome">' + f.nome + '</span><span class="chip roxo">' + f.dow + '</span></div>';
    }).join('') + '</div>' : '');
  const html = modoF ? htmlFer : htmlNormal;
  cachedStats[ck] = html;
  document.getElementById('stats-content').innerHTML = html;
  document.getElementById('configCard').classList.remove('show');
  focusModal('statsCard');
}

/* ============================================================
   16) PERFIL / PEDIDOS / VOTAÇÃO
   ============================================================ */
function salvarDadosPerfil() {
  const nome = document.getElementById('nomePerfil').value;
  const matr = document.getElementById('matriculaPerfil').value;
  const turma = document.getElementById('turmaPerfil').value;
  const ano = document.getElementById('anoPerfil').value;
  const setor = document.getElementById('setorPerfil').value;
  setStorageValue('braun_nome_completo', nome);
  setStorageValue('braun_matricula', matr);
  setStorageValue('braun_turma_perfil', turma);
  setStorageValue('braun_ano', ano);
  setStorageValue('braun_setor', setor);
  let region, grupo;
  if (['A','B','C','D'].indexOf(turma) > -1) { region = 'BR'; grupo = (turma === 'A' || turma === 'C') ? 'AC' : 'BD'; }
  else if (turma === '5x2') { region = '5x2'; grupo = '5x2'; }
  else if (turma.indexOf('1x1') === 0) { region = '1x1'; grupo = turma; }
  else { region = 'MNT'; grupo = (turma === 'E' || turma === 'G') ? 'EG' : 'FH'; }
  currentRegion = region; currentTurma = grupo;
  setStorageValue('braun_last_region', region);
  setStorageValue('braun_turma_' + region, grupo);
  currentAno = parseInt(ano) || 2026;
  anoAtualVisivel = currentAno;
  mesAtualVisivel = new Date().getMonth();
  _escalaCache.clear();
  atualizarLegenda1x1();
  gerarCalendario();
  tick();
  atualizarBannerAvisos();
  atualizarBadgeTurma();
  preencherDadosModais();
}
function preencherDadosModais() {
  const nome = getStorageValue('braun_nome_completo') || '---';
  const matr = getStorageValue('braun_matricula') || '---';
  const turma = getStorageValue('braun_turma_perfil') || '---';
  const ano = getStorageValue('braun_ano') || '---';
  const vt = document.getElementById('votacaoTurma');
  const vm = document.getElementById('votacaoMatricula');
  const pn = document.getElementById('pedidoNome');
  const pm = document.getElementById('pedidoMatricula');
  const pt = document.getElementById('pedidoTurma');
  const pa = document.getElementById('pedidoAno');
  if (vt) vt.innerText = turma;
  const avisoVoto = document.getElementById('votoAvisoTurma');
  if (avisoVoto) avisoVoto.style.display = (turma !== '---' && VOTACAO_TURMAS.indexOf(turma) === -1) ? 'block' : 'none';
  if (vm) vm.innerText = matr;
  if (pn) pn.innerText = nome;
  if (pm) pm.innerText = matr;
  if (pt) pt.innerText = turma;
  if (pa) pa.innerText = ano;
}
/* Votação dentro do app: o voto vai direto ao Apps Script (VOTO_API), que confere matrícula e aparelho antes de aceitar.
   Trava local: 1 voto por mês neste aparelho (qualquer matrícula), liberada sozinha no dia 1º do mês seguinte. */
const MESES_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function votoMesAtual() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function votoLiberaEm() { const d = new Date(), p = new Date(d.getFullYear(), d.getMonth() + 1, 1); return '01/' + String(p.getMonth() + 1).padStart(2, '0'); }
function votoTravado() {
  const reg = getJSON('braun_voto_mes', {});
  return !!reg.voted && reg.m === votoMesAtual();   // vale para o aparelho, mesmo que a matrícula seja trocada no Perfil
}
function votoTravarAparelho() {
  setStorageValue('braun_voto_mes', JSON.stringify({ m: votoMesAtual(), voted: true }));
  atualizarEstadoVoto();
}
function votoAparelhoId() {
  let id = getStorageValue('braun_device_id');
  if (!id) {
    id = (window.crypto && window.crypto.randomUUID) ? window.crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
    setStorageValue('braun_device_id', id);
  }
  return id;
}
function votoApiAtiva() { return /^https:\/\/script\.google\.com\//.test(VOTO_API); }
function atualizarEstadoVoto() {
  const bloco = document.getElementById('votoFormBloco');
  const trav = document.getElementById('votoTravado');
  const travado = votoTravado();
  if (bloco) bloco.style.display = travado ? 'none' : 'block';
  if (trav) trav.style.display = travado ? 'block' : 'none';
  if (travado) {
    const set = function (id, txt) { const el = document.getElementById(id); if (el) el.textContent = txt; };
    set('votoTravadoMes', MESES_PT[new Date().getMonth()]);
    set('votoTravadoData', votoLiberaEm());
  }
  votoAtualizarMenu();
}
// Item "Colaborador do Mês" do menu: depois do voto fica esmaecido e a aba não abre até o mês seguinte
function votoAtualizarMenu() {
  const btn = document.getElementById('drawerColaborador'), sub = document.getElementById('drawerColaboradorSub');
  if (!btn || !sub) return;
  const votou = votoTravado();
  btn.classList.toggle('concluido', votou);
  btn.setAttribute('aria-disabled', votou ? 'true' : 'false');
  sub.textContent = votou ? 'Voto registrado em ' + MESES_PT[new Date().getMonth()] : 'Votação mensal';
}
/* Consulta ao servidor: true = esta matrícula (ou este aparelho) já votou no mês, false = ainda não, null = não deu para consultar.
   Vale em qualquer aparelho, porque a conta é pela matrícula. */
function votoJaVotouNoServidor(matricula) {
  if (!votoApiAtiva() || !matricula) return Promise.resolve(null);
  return new Promise(function (resolve) {
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const t = setTimeout(function () { if (ctrl) ctrl.abort(); resolve(null); }, 9000);
    fetch(VOTO_API + '?acao=consultar&matricula=' + encodeURIComponent(matricula) + '&dev=' + encodeURIComponent(votoAparelhoId()) + '&t=' + Date.now(), { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (j) { clearTimeout(t); resolve(j && typeof j.votou === 'boolean' ? j.votou : null); })
      .catch(function () { clearTimeout(t); resolve(null); });
  });
}
function votoSincronizar() {
  const mat = getStorageValue('braun_matricula') || '';
  if (!votoApiAtiva() || !mat || votoTravado()) return;
  votoJaVotouNoServidor(mat).then(function (jaVotou) { if (jaVotou === true) votoTravarAparelho(); });
}
// ao abrir o app: atualiza o menu e confere o voto do mês
setTimeout(function () { votoAtualizarMenu(); votoSincronizar(); }, 3500);
let votoEnviando = false;
function abrirFormularioVotacao() {   // botão "Votar agora": envia o voto direto ao servidor, sem abrir formulário
  const turma = getStorageValue('braun_turma_perfil') || '';
  const matricula = getStorageValue('braun_matricula') || '';
  const votoInput = document.getElementById('votoNome');
  const voto = votoInput ? votoInput.value.trim() : '';

  if (!turma) { toast('Preencha sua turma no Perfil primeiro.', 'aviso'); return; }
  if (VOTACAO_TURMAS.indexOf(turma) === -1) { toast('A votação é apenas para as turmas A, B, C e D.', 'aviso', 5000); return; }
  if (!matricula) { toast('Preencha sua matrícula no Perfil primeiro.', 'aviso'); return; }
  if (votoTravado()) { toast('Você já votou neste mês. A votação libera no dia 1º do próximo mês.', 'aviso', 5000); return; }
  if (!voto) { toast('Digite o nome do colaborador que você quer votar.', 'aviso'); return; }
  if (!votoApiAtiva()) { toast('Votação indisponível no momento.', 'aviso'); return; }
  if (votoEnviando) return;
  votoEnviando = true;
  const btn = document.querySelector('[data-action="votar"]');
  const btnHtml = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.style.opacity = '0.75'; btn.innerHTML = '<span class="nv-spin" aria-hidden="true"></span>Enviando...'; }
  const fim = function () { votoEnviando = false; if (btn) { btn.disabled = false; btn.style.opacity = ''; btn.innerHTML = btnHtml; } };
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);
  const q = '?acao=votar&turma=' + encodeURIComponent(turma) + '&matricula=' + encodeURIComponent(matricula) +
    '&voto=' + encodeURIComponent(voto) + '&dev=' + encodeURIComponent(votoAparelhoId()) + '&t=' + Date.now();
  fetch(VOTO_API + q, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
    .then(function (r) { return r.text(); })
    .then(function (txt) { let j = null; try { j = JSON.parse(txt); } catch (e) {} return j || { ok: false, motivo: 'resposta' }; })
    .then(function (j) {
      clearTimeout(t); fim();
      if (j && j.ok === true) { if (votoInput) votoInput.value = ''; votoTravarAparelho(); toast('Voto registrado! Obrigado.', 'sucesso', 4000); return; }
      if (j && j.motivo === 'aparelho') { votoTravarAparelho(); toast('Este aparelho já votou neste mês.', 'aviso', 5000); return; }
      if (j && j.motivo === 'matricula') { toast('Esta matrícula já votou neste mês. Confira a matrícula no seu Perfil.', 'aviso', 5000); return; }
      if (j && j.motivo === 'dados') { toast('Confira os dados e tente de novo.', 'aviso', 5000); return; }
      if (j && j.motivo === 'resposta') { toast('O servidor da votação respondeu algo inesperado. Avise o responsável pelo app.', 'aviso', 6000); return; }
      toast('Não foi possível registrar agora. Tente de novo.', 'aviso', 5000);
    })
    .catch(function () { clearTimeout(t); fim(); toast('Não foi possível enviar agora. Confira a internet e tente de novo.', 'aviso', 5000); });
}
// Versão escrita no rodapé do menu: vem sempre do APP_VERSION (boot.js), então acompanha cada publicação sem mexer em mais nada
(function () {
  const el = document.getElementById('appVersaoTxt');
  if (el && window.APP_VERSION) el.textContent = 'Versão ' + window.APP_VERSION;
})();
/* Galeria de vencedores (Colaborador do Mês): dados em vencedores.json, fotos em fotos/vencedores/ */
const MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
let galeriaDados = null, galeriaAno = null;
function galeriaIniciais(nome) {
  const p = String(nome).trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '?';
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
function galeriaFotoValida(f) { return /^[\w\-./]+\.(jpe?g|png|webp|avif)$/i.test(f) && f.indexOf('..') === -1 && f.charAt(0) !== '/'; }
function galeriaMostrarMsg(txt) {
  const msg = document.getElementById('galeriaMsg'); if (!msg) return;
  msg.textContent = txt || ''; msg.style.display = txt ? 'block' : 'none';
}
function openGaleriaVencedores() {
  closeHamburger();
  focusModal('galeriaVencedoresCard');
  galeriaCarregar();
}
function galeriaEsqueleto() {   // cartões "carregando" (brilho), em vez de só um texto
  const grade = document.getElementById('galeriaGrade'); if (!grade) return;
  grade.textContent = '';
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('div'); c.className = 'gal-card sk'; c.setAttribute('aria-hidden', 'true');
    const f = document.createElement('div'); f.className = 'gal-foto';
    const l1 = document.createElement('div'); l1.className = 'sk-linha';
    const l2 = document.createElement('div'); l2.className = 'sk-linha curta';
    c.appendChild(f); c.appendChild(l1); c.appendChild(l2); grade.appendChild(c);
  }
}
function galeriaCarregar() {
  galeriaMostrarMsg('');
  galeriaEsqueleto();
  fetch('vencedores.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
    .then(function (d) {
      galeriaDados = (d && Array.isArray(d.anos)) ? d.anos.filter(function (x) { return x && x.ano; }) : [];
      const hoje = new Date().getFullYear();
      if (!galeriaAno || !galeriaDados.some(function (x) { return x.ano === galeriaAno; })) {
        galeriaAno = galeriaDados.some(function (x) { return x.ano === hoje; }) ? hoje : (galeriaDados.length ? galeriaDados[galeriaDados.length - 1].ano : null);
      }
      galeriaMostrarMsg('');
      galeriaRenderizar();
    })
    .catch(function () { const g = document.getElementById('galeriaGrade'); if (g) g.textContent = ''; galeriaMostrarMsg('Não foi possível carregar a galeria agora. Verifique a internet e tente de novo.'); });
}
function galeriaRenderizar() {
  const grade = document.getElementById('galeriaGrade'), anosEl = document.getElementById('galeriaAnos');
  if (!grade || !anosEl) return;
  grade.textContent = ''; anosEl.textContent = '';
  const anos = galeriaDados || [];
  if (!anos.length) { anosEl.style.display = 'none'; galeriaMostrarMsg('Nenhum vencedor cadastrado ainda.'); return; }
  anosEl.style.display = anos.length > 1 ? 'flex' : 'none';
  anos.forEach(function (x) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gal-ano' + (x.ano === galeriaAno ? ' ativo' : ''); b.textContent = String(x.ano);
    b.addEventListener('click', function () { galeriaAno = x.ano; galeriaRenderizar(); });
    anosEl.appendChild(b);
  });
  const reg = anos.filter(function (x) { return x.ano === galeriaAno; })[0] || anos[anos.length - 1];
  for (let m = 1; m <= 12; m++) {
    const v = (reg.meses || []).filter(function (x) { return Number(x.mes) === m; })[0] || {};
    const nome = String(v.nome || '').trim(), turma = String(v.turma || '').trim(), foto = String(v.foto || '').trim();
    const temFoto = !!nome && galeriaFotoValida(foto);
    const card = document.createElement(temFoto ? 'button' : 'div');
    if (temFoto) card.type = 'button';
    card.className = 'gal-card' + (nome ? '' : ' vazio');
    const mes = document.createElement('div'); mes.className = 'gal-mes'; mes.textContent = MESES_NOME[m - 1];
    const box = document.createElement('div'); box.className = 'gal-foto';
    const ini = function () { box.textContent = ''; const d = document.createElement('div'); d.className = 'gal-ini'; d.textContent = galeriaIniciais(nome); box.appendChild(d); };
    if (temFoto) {
      const img = document.createElement('img');
      img.src = foto; img.alt = 'Foto de ' + nome; img.loading = 'lazy'; img.decoding = 'async';
      img.addEventListener('error', ini);
      box.appendChild(img);
    } else if (nome) {
      ini();
    } else {
      const ic = document.createElement('span'); ic.className = 'material-symbols-outlined'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = 'emoji_events'; box.appendChild(ic);
    }
    const nm = document.createElement('div'); nm.className = 'gal-nome'; nm.textContent = nome || 'A definir';
    const tm = document.createElement('div'); tm.className = 'gal-turma'; tm.textContent = turma ? 'Turma ' + turma : '';
    card.appendChild(mes); card.appendChild(box); card.appendChild(nm); card.appendChild(tm);
    if (temFoto) card.addEventListener('click', function () { galeriaAmpliar(foto, nome, MESES_NOME[m - 1] + ' de ' + reg.ano + (turma ? ' · Turma ' + turma : '')); });
    grade.appendChild(card);
  }
}
function galeriaAmpliar(foto, nome, sub) {
  const old = document.getElementById('galeriaZoom'); if (old) old.remove();
  const ov = document.createElement('div'); ov.id = 'galeriaZoom'; ov.className = 'gal-zoom';
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Foto de ' + nome);
  const img = document.createElement('img'); img.src = foto; img.alt = 'Foto de ' + nome;
  const n = document.createElement('div'); n.className = 'gal-zoom-nome'; n.textContent = nome;
  const s = document.createElement('div'); s.className = 'gal-zoom-sub'; s.textContent = sub;
  ov.appendChild(img); ov.appendChild(n); ov.appendChild(s);
  const fechar = function () { ov.remove(); document.removeEventListener('keydown', tecla, true); };
  const tecla = function (e) { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };   // Esc fecha só a foto, e não a galeria
  ov.addEventListener('click', fechar);
  document.addEventListener('keydown', tecla, true);
  document.body.appendChild(ov);
}
function limparPedido() {
  const card = document.getElementById('meusPedidosCard'); if (!card) return;
  card.querySelectorAll('.pedido-qtd, .pedido-tam, .pedido-nome-livre').forEach(function (i) { i.value = ''; });
  const obs = document.getElementById('pedidoObs'); if (obs) obs.value = '';
}
function enviarPedidoEmail() {
  const nome = getStorageValue('braun_nome_completo') || '';
  const matr = getStorageValue('braun_matricula') || '';
  const turma = getStorageValue('braun_turma_perfil') || '';
  const ano = getStorageValue('braun_ano') || '';
  const setor = getStorageValue('braun_setor') || '';
  const obs = document.getElementById('pedidoObs').value.trim();
  const L1 = [], L2 = [], L3 = [];
  document.querySelectorAll('#meusPedidosCard .pedido-item-row').forEach(function (row) {
    const li = row.querySelector('.pedido-nome-livre');
    const ni = li ? li.value.trim() : (row.dataset.item || '');
    if (!ni) return;
    const qi = row.querySelector('.pedido-qtd'), ti = row.querySelector('.pedido-tam');
    const q = qi ? qi.value.trim() : '', t = ti ? ti.value.trim() : '';
    if (!q || q === '0') return;
    let l = '• ' + ni + ': ' + q + ' un.';
    if (t) l += ' — Tamanho: ' + t;
    if (row.dataset.secao === 'uniformes') L1.push(l);
    else if (row.dataset.secao === 'epis') L2.push(l);
    else L3.push(l);
  });
  if (!L1.length && !L2.length && !L3.length) { toast('Preencha a quantidade de pelo menos um item.', 'aviso'); return; }
  let c = 'Nome: ' + nome + '\nMatrícula: ' + matr + '\nTurma: ' + turma + '\n';
  if (setor) c += 'Setor: ' + setor + '\n';
  c += 'Ano: ' + ano + '\n\nITENS SOLICITADOS\n=================\n\n';
  if (L1.length) c += 'UNIFORMES:\n' + L1.join('\n') + '\n\n';
  if (L2.length) c += 'EQUIPAMENTOS DE PROTEÇÃO (EPIs):\n' + L2.join('\n') + '\n\n';
  if (L3.length) c += 'OUTROS ITENS:\n' + L3.join('\n') + '\n\n';
  if (obs) c += 'OBSERVAÇÕES:\n' + obs + '\n';
  const a = 'Pedido de Materiais - ' + (nome || 'Colaborador') + (matr ? ' (' + matr + ')' : '');
  window.location.href = 'mailto:' + EMAILS_PEDIDOS.join(',') + '?subject=' + encodeURIComponent(a) + '&body=' + encodeURIComponent(c);
  toast('Abrindo seu e-mail...', 'info');
}

/* ============================================================
   17) FÉRIAS
   ============================================================ */
function saveFerias() {
  const ini = document.getElementById('feriasInicio').value;
  const fim = document.getElementById('feriasFim').value;
  if (!ini || !fim) { toast('Preencha as duas datas.', 'aviso'); return; }
  if (ini > fim) { toast('A data de início não pode ser após o término.', 'erro'); return; }
  setStorageValue('braun_ferias_inicio', ini);
  setStorageValue('braun_ferias_fim', fim);
  clearFeriasCache();
  closeAllModals(); gerarCalendario(); tick(); atualizarBannerAvisos();
  toast('Férias programadas.', 'sucesso');
}
function confirmarClearFerias() {
  toastConfirm('Deseja limpar o período de férias?', function (ok) {
    if (!ok) return;
    removeStorageValue('braun_ferias_inicio'); removeStorageValue('braun_ferias_fim');
    clearFeriasCache();
    closeAllModals(); gerarCalendario(); tick(); atualizarBannerAvisos();
    toast('Férias removidas.', 'info');
  });
}

/* ---------- SUGESTÃO INTELIGENTE DE FÉRIAS ---------- */
function popularMesesFerias() {
  const sel = document.getElementById('feriasMes'); if (!sel) return;
  sel.innerHTML = '';
  const nomes = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const hoje = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    const opt = document.createElement('option');
    opt.value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    opt.innerText = nomes[d.getMonth()] + ' ' + d.getFullYear();
    sel.appendChild(opt);
  }
}
function calcularDiasEmCasaFerias(S, E) {
  let X = new Date(S.getTime());
  for (let i = 0; i < 10; i++) {
    const prev = new Date(X.getTime()); prev.setDate(prev.getDate() - 1);
    if (!isTrabalhando(prev, currentRegion, currentTurma)) X = prev; else break;
  }
  let Y = new Date(E.getTime());
  for (let i = 0; i < 10; i++) {
    const nx = new Date(Y.getTime()); nx.setDate(nx.getDate() + 1);
    if (!isTrabalhando(nx, currentRegion, currentTurma)) Y = nx; else break;
  }
  return Math.round((Y.getTime() - X.getTime()) / 86400000) + 1;
}
function sugerirFerias() {
  const mesStr = document.getElementById('feriasMes').value;
  const duracao = parseInt(document.getElementById('feriasDuracao').value) || 30;
  if (duracao < 5 || duracao > 60) { toast('Escolha entre 5 e 60 dias.', 'aviso'); return; }
  if (!mesStr) { toast('Escolha um mês.', 'aviso'); return; }
  const partes = mesStr.split('-');
  const ano = parseInt(partes[0]), mes = parseInt(partes[1]) - 1;
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dnm = new Date(ano, mes + 1, 0).getDate();
  const cands = [];
  for (let d = 1; d <= dnm; d++) {
    const S = new Date(ano, mes, d);
    if (S <= hoje) continue;
    const E = new Date(S.getTime()); E.setDate(E.getDate() + duracao - 1);
    const hd = calcularDiasEmCasaFerias(S, E);
    cands.push({ S: S, E: E, homeDays: hd, ganho: hd - duracao });
  }
  if (!cands.length) { toast('Nenhuma data disponível nesse mês.', 'aviso'); return; }
  cands.sort(function (a, b) { if (b.homeDays !== a.homeDays) return b.homeDays - a.homeDays; return a.S.getTime() - b.S.getTime(); });
  const top = [];
  for (let i = 0; i < cands.length && top.length < 5; i++) {
    const c = cands[i];
    if (!top.some(function (t) { return Math.abs(t.S.getTime() - c.S.getTime()) < 3 * 86400000; })) top.push(c);
  }
  renderSugestoesFerias(top, duracao);
}
function rolarParaSugestoes() {
  const modal = document.getElementById('feriasCard'), alvo = document.getElementById('sugestoesFerias');
  if (!modal || !alvo) return;
  const ativo = document.activeElement;
  if (ativo && ativo !== document.body && ativo.blur) ativo.blur();   // fecha o teclado do campo de dias
  const posicionar = function (suave) {
    const barra = modal.querySelector('.modal-bar');
    const desejado = modal.getBoundingClientRect().top + (barra ? barra.offsetHeight : 60) + 12;
    const delta = alvo.getBoundingClientRect().top - desejado;
    if (Math.abs(delta) < 4) return;
    if (suave && modal.scrollTo) modal.scrollTo({ top: Math.max(0, modal.scrollTop + delta), behavior: 'smooth' });
    else modal.scrollTop = Math.max(0, modal.scrollTop + delta);
  };
  posicionar(true);
  // o teclado e o layout podem mudar logo após o toque: confere de novo e corrige sem animação
  setTimeout(function () { posicionar(false); }, 300);
  setTimeout(function () { posicionar(false); }, 700);
}
function renderSugestoesFerias(sug, duracao) {
  const container = document.getElementById('sugestoesFerias');
  if (!sug.length) {
    container.innerHTML = '<p style="font-size:0.85em;opacity:0.6;text-align:center;">Sem sugestões para esse mês.</p>';
    rolarParaSugestoes();
    return;
  }
  const nomeDia = ['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
  let html = '<p class="pg-lead" style="margin:4px 0 12px;font-size:0.88rem;">Toque numa opção para preencher as datas:</p>';
  sug.forEach(function (s, i) {
    const iniF = s.S.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const fimF = s.E.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    let retorno = new Date(s.E.getTime());
    for (let j = 0; j < 15; j++) {
      retorno.setDate(retorno.getDate() + 1);
      if (isTrabalhando(retorno, currentRegion, currentTurma)) break;
    }
    const retornoF = retorno.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    const retornoDia = nomeDia[retorno.getDay()];
    const chip = s.ganho > 0 ? '<span class="sug-chip ganho">+' + s.ganho + ' dia' + (s.ganho > 1 ? 's' : '') + '</span>' : '<span class="sug-chip neutro">sem ganho</span>';
    const melhor = i === 0 ? '<span class="sug-melhor"><span class="material-symbols-outlined" aria-hidden="true">star</span>Melhor opção</span>' : '';
    html += '<div data-sugestao-ini="' + s.S.toISOString().split('T')[0] + '" data-sugestao-fim="' + s.E.toISOString().split('T')[0] + '" class="sugestao-ferias-item' + (i === 0 ? ' destaque' : '') + '" role="button" tabindex="0">' + melhor +
      '<div class="sug-topo"><div class="sug-datas">' + iniF + ' → ' + fimF + '</div>' + chip + '</div>' +
      '<div class="sug-info">Você ficará <strong>' + s.homeDays + ' dias em casa</strong> consecutivos.</div>' +
      '<div class="sug-retorno"><span class="material-symbols-outlined" aria-hidden="true">work</span>Retorno: <strong>' + retornoF + '</strong> (' + retornoDia + ')</div>' +
      '</div>';
  });
  container.innerHTML = html;
  container.querySelectorAll('.sugestao-ferias-item').forEach(function (el) {
    const aplicar = function () {
      document.getElementById('feriasInicio').value = el.dataset.sugestaoIni;
      document.getElementById('feriasFim').value = el.dataset.sugestaoFim;
      toast('Datas preenchidas! Toque em Salvar período.', 'sucesso', 2500);
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    el.addEventListener('click', aplicar);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); aplicar(); } });
  });
  rolarParaSugestoes();
}

/* ============================================================
   18) DARK MODE + NAV
   ============================================================ */
function atualizarThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  meta.setAttribute('content', document.documentElement.classList.contains('dark-mode') ? '#121212' : '#00A97A');
}
function toggleDarkMode() { document.documentElement.classList.toggle('dark-mode'); setStorageValue('braun_dark_mode', document.documentElement.classList.contains('dark-mode')); atualizarThemeColor(); }
function toggleMinimalGreeting() { setStorageValue('braun_minimal_greeting', document.getElementById('minimalGreetingToggle').checked ? 'true' : 'false'); aplicarModoFeriados(); gerarCalendario(); tick(); }
function toggleVoiceResponse() { setStorageValue('braun_voice_response', document.getElementById('voiceResponseToggle').checked ? 'true' : 'false'); }
function atualizarTituloMes() {
  const dt = new Date(anoAtualVisivel, mesAtualVisivel, 1);
  const nome = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(dt);
  const el = document.getElementById('mesNavTitle');
  if (el) el.innerText = nome.charAt(0).toUpperCase() + nome.slice(1);
}
function mudarMes(d) {
  mesAtualVisivel += d;
  if (mesAtualVisivel > 11) { mesAtualVisivel = 0; anoAtualVisivel++; }
  else if (mesAtualVisivel < 0) { mesAtualVisivel = 11; anoAtualVisivel--; }
  if (anoAtualVisivel < 2026) { anoAtualVisivel = 2026; mesAtualVisivel = 0; }
  if (anoAtualVisivel > 2027) { anoAtualVisivel = 2027; mesAtualVisivel = 11; }
  if (anoAtualVisivel !== parseInt(currentAno)) {
    currentAno = anoAtualVisivel; setStorageValue('braun_ano', String(currentAno));
    _escalaCache.clear(); gerarCalendario();
    setTimeout(function () { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }, 150);
  } else { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }
  atualizarTituloMes();
}
function irParaHoje() {
  const h = new Date(); mesAtualVisivel = h.getMonth(); anoAtualVisivel = h.getFullYear();
  if (anoAtualVisivel < 2026 || anoAtualVisivel > 2027) { anoAtualVisivel = 2026; mesAtualVisivel = 0; }
  if (anoAtualVisivel !== parseInt(currentAno)) {
    currentAno = anoAtualVisivel; setStorageValue('braun_ano', String(currentAno));
    _escalaCache.clear(); gerarCalendario();
    setTimeout(function () { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }, 150);
  } else { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }
  atualizarTituloMes();
}
function atualizarOffsetCalendario() {
  const sb = document.querySelector('.sticky-header-block'); if (!sb) return;
  const top = parseFloat(getComputedStyle(sb).top) || 0;
  document.documentElement.style.setProperty('--cal-offset', Math.round(top + sb.offsetHeight + 25) + 'px');
}
function scrollParaMes(mes, ano) {
  let c = document.querySelector('.mes-container[data-mes="' + mes + '"][data-ano="' + ano + '"]');
  if (!c) {
    currentAno = ano; setStorageValue('braun_ano', String(currentAno));
    _escalaCache.clear(); gerarCalendario();
    setTimeout(function () {
      c = document.querySelector('.mes-container[data-mes="' + mes + '"][data-ano="' + ano + '"]');
      if (c) {
        atualizarOffsetCalendario();
        c.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 200); return;
  }
  atualizarOffsetCalendario();
  c.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function scrollToToday() {
  const h = new Date(); mesAtualVisivel = h.getMonth(); anoAtualVisivel = h.getFullYear();
  if (anoAtualVisivel < 2026 || anoAtualVisivel > 2027) { anoAtualVisivel = 2026; mesAtualVisivel = 0; }
  if (anoAtualVisivel !== parseInt(currentAno)) {
    currentAno = anoAtualVisivel; setStorageValue('braun_ano', String(currentAno));
    _escalaCache.clear(); gerarCalendario();
    setTimeout(function () { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }, 200);
  } else { scrollParaMes(mesAtualVisivel, anoAtualVisivel); }
  atualizarTituloMes();
}
var welcomeTimer = null;
var welcomeMostrado = false;
var welcomeIniciarTimer = null;
function goToGreeting() {
  const w = document.getElementById('welcomeScreen');
  if (!w || w.classList.contains('hide')) return;
  if (welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = null; }
  w.classList.add('hide');
  setTimeout(function () { w.style.display = 'none'; document.documentElement.classList.remove('welcome-on'); setStorageValue('braun_visited', 'true'); atualizarThemeColor(); scrollToToday(); }, 600);
}
function boasVindas() {
  const w = document.getElementById('welcomeScreen');
  if (!w) return;
  const nomeCompleto = (getStorageValue('braun_nome_completo') || '').trim();
  const temNome = nomeCompleto.length > 0;
  const visitado = getStorageValue('braun_visited');
  if (!temNome && visitado) { document.documentElement.classList.remove('welcome-on'); return; }
  if (welcomeMostrado) return;
  welcomeMostrado = true;

  const h = new Date().getHours();
  const saud = (h >= 5 && h < 12) ? 'Bom dia' : (h >= 12 && h < 18) ? 'Boa tarde' : 'Boa noite';
  const ey = document.getElementById('wEyebrow'), nm = document.getElementById('wName'), sb = document.getElementById('wSub');
  if (ey) ey.textContent = saud;
  if (temNome) {
    const p = nomeCompleto.split(/\s+/)[0];
    const nome = p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
    if (nm) nm.textContent = nome;
    if (sb) sb.textContent = 'Bem-vindo ao Braun OnLine';
    w.setAttribute('aria-label', saud + ', ' + nome + '. Bem-vindo ao Braun OnLine. Toque para continuar');
  } else {
    if (nm) nm.textContent = 'Bem-vindo';
    if (sb) sb.textContent = 'Empowering Global Health Workforce';
  }
  if (sb && document.documentElement.classList.contains('natal')) sb.textContent = 'Feliz Natal e boas festas';
  const slot = w.querySelector('.w-logo');
  const src = document.querySelector('header .brand-logo-svg');
  if (slot && src && !slot.firstChild) {
    const c = src.cloneNode(true);
    ['class', 'role', 'aria-label'].forEach(function (a) { c.removeAttribute(a); });
    const t = c.querySelector('title'); if (t) t.remove();
    c.setAttribute('aria-hidden', 'true');
    slot.appendChild(c);
  }
  // Barra de status acompanha o verde da tela de boas-vindas
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', '#00A97A');
  w.style.display = 'flex';
  if (temNome) {
    // O tempo só começa a contar quando as fontes/ícones estão prontos: assim o layout termina de montar
    // antes de a welcome screen sair (4,2 s, um pouco mais que antes).
    welcomeIniciarTimer = function () {
      welcomeIniciarTimer = null;
      if (welcomeTimer) return;
      w.classList.add('auto');
      welcomeTimer = setTimeout(goToGreeting, 4200);
    };
    if (document.documentElement.classList.contains('fonts-ok')) welcomeIniciarTimer();
    else window.addEventListener('braun-fonts', function () { if (welcomeIniciarTimer) welcomeIniciarTimer(); }, { once: true });
  }
}

/* ============================================================
   19) BACKUP / ICS
   ============================================================ */
function exportarBackup() {
  try {
    const data = { schema: SCHEMA_VERSION, app: 'BraunOnLine', versao: window.APP_VERSION, exportado_em: new Date().toISOString(), dados: {} };
    BACKUP_KEYS.forEach(function (k) { const v = getStorageValue(k); if (v !== null) data.dados[k] = v; });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'braun-backup-' + new Date().toISOString().split('T')[0] + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    toast('Backup exportado com sucesso.', 'sucesso');
  } catch (e) { console.error(e); toast('Falha ao exportar backup.', 'erro'); }
}
function importarBackup() { document.getElementById('backupFileInput').click(); }
function handleBackupFile(ev) {
  const file = ev.target.files && ev.target.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = function (e) {
    try {
      const j = JSON.parse(e.target.result);
      if (!j || typeof j !== 'object' || !j.dados) throw new Error('Formato inválido.');
      if ((j.schema || 0) > SCHEMA_VERSION) { toast('Backup de versão mais nova.', 'erro', 5000); return; }
      toastConfirm('Isso substituirá seus dados atuais. Continuar?', function (ok) {
        if (!ok) return;
        Object.keys(j.dados).forEach(function (k) { setStorageValue(k, j.dados[k]); });
        toast('Backup restaurado. Recarregando...', 'sucesso');
        setTimeout(function () { window.location.reload(); }, 900);
      });
    } catch (err) { console.error(err); toast('Arquivo de backup inválido.', 'erro'); }
  };
  r.readAsText(file); ev.target.value = '';
}
function exportarEscalaICS() {
  const ano = parseInt(currentAno), turma = currentTurma, region = currentRegion;
  const nomeTurma = getStorageValue('braun_turma_perfil') || turma;
  const ics = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Braun OnLine//Escala//PT','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Escala Braun - ' + nomeTurma,'X-WR-TIMEZONE:America/Sao_Paulo'];
  for (let m = 0; m < 12; m++) {
    for (let d = 1; d <= new Date(ano, m + 1, 0).getDate(); d++) {
      const data = new Date(ano, m, d);
      const trab = isTrabalhando(data, region, turma);
      const fer = isFerias(data);
      if (!trab && !fer) continue;
      const yyyy = data.getFullYear(), mm = String(data.getMonth() + 1).padStart(2, '0'), dd = String(data.getDate()).padStart(2, '0');
      const dStr = '' + yyyy + mm + dd;
      const ed = new Date(data); ed.setDate(ed.getDate() + 1);
      const eStr = '' + ed.getFullYear() + String(ed.getMonth() + 1).padStart(2, '0') + String(ed.getDate()).padStart(2, '0');
      ics.push('BEGIN:VEVENT');
      ics.push('UID:' + dStr + '-braun-' + turma + '@braunonline');
      ics.push('DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z');
      ics.push('DTSTART;VALUE=DATE:' + dStr);
      ics.push('DTEND;VALUE=DATE:' + eStr);
      ics.push('SUMMARY:' + (fer ? 'FERIAS' : 'TRABALHO'));
      ics.push('DESCRIPTION:' + (fer ? 'Periodo de ferias' : 'Dia de trabalho - ' + nomeTurma));
      ics.push('END:VEVENT');
    }
  }
  ics.push('END:VCALENDAR');
  const blob = new Blob([ics.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'Escala_Braun_' + nomeTurma + '_' + ano + '.ics';
  document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  toast('Arquivo .ics gerado!', 'sucesso', 4500);
}

/* ============================================================
   20) CARTILHAS
   ============================================================ */
const cartilhasData = [
  { id:'comousar', icone:'help', titulo:'Como usar o Braun OnLine', conteudo:'<p>Bem-vindo ao <strong>Braun OnLine</strong>! Este guia mostra, em poucos minutos, como aproveitar cada recurso do app.</p><h4>Sua escala</h4><div class="cartilha-destaque"><strong>📅 Calendário</strong><br>Os dias coloridos mostram a sua escala. Use as abas do rodapé para alternar entre <b>ECOFLAC</b>, <b>MANUT.</b>, <b>MEDICAL</b> e <b>1x1</b>, e a aba <b>BUSCAR</b> para consultar qualquer data.</div><div class="cartilha-destaque"><strong>✏️ Anotações</strong><br>Toque em qualquer dia para escrever um lembrete.</div><h4>Ferramentas do dia a dia</h4><ul><li><b>Programar férias:</b> a ferramenta de Sugestão mostra as datas que rendem mais dias em casa.</li><li><b>Meus Pedidos:</b> preencha quantidade e tamanho e envie por e-mail (menu ☰ → Meus Pedidos).</li><li><b>Ramais Úteis:</b> contatos internos e o ramal de emergência.</li><li><b>Estatísticas:</b> dias trabalhados e folgas na sua escala.</li></ul><h4>Tudo no menu ☰</h4><p>O menu reúne todas as telas do app: Perfil, Ramais, Colaborador do Mês, Pedidos, Férias, Cartilhas, Conquistas, Novidades, Pesquisar Escala, Estatísticas e Configurações. Em cada tela, o botão <b>Voltar</b>, no canto superior esquerdo, leva de volta ao app.</p><h4>Seus dados</h4><div class="ct-alerta"><strong>💾 Backup:</strong> menu ☰ → Configurações → Exportar Backup (JSON). Guarde o arquivo para recuperar seus dados se trocar de aparelho.<br><br><strong>🔔 Atualizações:</strong> sempre que aparecer um aviso verde no topo da tela, toque em <b>Atualizar</b>.</div>', quiz:[{pergunta:'Como você faz backup?',opcoes:['Tocando no calendário','Menu ☰ → Configurações → Exportar Backup','Reiniciando','Falando com supervisor'],certa:1},{pergunta:'Onde programa férias?',opcoes:['Nas Cartilhas','No Meu Perfil','No menu ☰ → Programar Férias','Não dá'],certa:2},{pergunta:'O que fazer quando aparecer o aviso verde de nova versão no topo?',opcoes:['Ignorar','Tocar em Atualizar','Desinstalar','Reiniciar'],certa:1},{pergunta:'Quais abas do rodapé alternam a escala?',opcoes:['Perfil, Pedidos e Férias','ECOFLAC, MANUT., MEDICAL e 1x1','Kaizen, 5S e PDCA','Hoje, Mês e Ano'],certa:1},{pergunta:'Como criar um lembrete em um dia?',opcoes:['Pelo menu Privacidade','Tocando no dia e escrevendo a anotação','Exportando o backup','Não é possível'],certa:1},{pergunta:'Para que serve a Sugestão de férias?',opcoes:['Calcular salário','Descobrir datas que rendem mais dias em casa','Trocar de turma','Enviar pedidos'],certa:1},{pergunta:'Como enviar um pedido de uniforme ou EPI?',opcoes:['Ligando para o RH','Preenchendo quantidade e tamanho e enviando por e-mail','Pelo QR Code','Não é possível'],certa:1},{pergunta:'Qual botão leva de volta ao app a partir de qualquer tela?',opcoes:['Hoje','Atualizar','Voltar, no canto superior esquerdo','Buscar'],certa:2},{pergunta:'Como consultar a escala de uma data qualquer?',opcoes:['Pela aba BUSCAR do rodapé','Pedindo ao RH','Apagando o calendário','Não é possível'],certa:0},{pergunta:'Onde ficam o Colaborador do Mês e as Conquistas?',opcoes:['Só no rodapé','No menu ☰','Dentro do Backup','Não existem no app'],certa:1},{pergunta:'Por que exportar o backup?',opcoes:['Para trocar de turma','Para liberar a bateria','Para acelerar o app','Para recuperar seus dados se trocar de aparelho'],certa:3}] },
  { id:'kaizen', icone:'trending_up', titulo:'Kaizen – Melhoria Contínua', conteudo:'<p><strong>Kaizen</strong> significa “mudança para melhor”. É a prática de melhorar um pouco a cada dia, com a participação de todos, da operação à liderança.</p><h4>Princípios</h4><div class="cartilha-destaque"> • Eliminar desperdícios<br> • Padronizar processos<br> • Envolver todos<br> • Focar em dados</div><h4>Os 7 desperdícios</h4><ul><li>Superprodução</li><li>Espera</li><li>Transporte desnecessário</li><li>Processamento excessivo</li><li>Estoque excessivo</li><li>Movimentação desnecessária</li><li>Defeitos e retrabalho</li></ul><h4>No dia a dia</h4><div class="cartilha-exemplo"><b>Gemba:</b> vá até onde o trabalho acontece, observe e converse com quem executa a tarefa.<br><br><b>Exemplo:</b> reorganizar a bancada para reduzir a movimentação já é um Kaizen.</div><div class="ct-alerta">Toda ideia conta: uma melhoria pequena, repetida por muita gente, gera grandes resultados.</div>', quiz:[{pergunta:'O que significa Kaizen?',opcoes:['Grande revolução','Mudança para melhor','Padronização','Controle'],certa:1},{pergunta:'Um princípio do Kaizen:',opcoes:['Grandes mudanças','Eliminar desperdícios','Centralizar','Ignorar dados'],certa:1},{pergunta:'Kaizen busca melhorias:',opcoes:['Na produção','Na gestão','Pequenas e diárias','Em crises'],certa:2},{pergunta:'Quem participa das melhorias no Kaizen?',opcoes:['Só a diretoria','Todos os colaboradores','Apenas consultores','Somente a qualidade'],certa:1},{pergunta:'Focar em dados significa:',opcoes:['Decidir por intuição','Basear decisões em medições e fatos','Ignorar indicadores','Esperar o problema piorar'],certa:1},{pergunta:'Padronizar processos ajuda a:',opcoes:['Aumentar a variação','Manter o ganho da melhoria','Eliminar treinamentos','Reduzir a comunicação'],certa:1},{pergunta:'Qual destes é um dos 7 desperdícios?',opcoes:['Trabalho em equipe','Treinamento','Espera','Organização'],certa:2},{pergunta:'Gemba é:',opcoes:['Um tipo de relatório','O local onde o trabalho acontece','Uma ferramenta de estoque','Um prêmio interno'],certa:1},{pergunta:'Reorganizar a bancada para reduzir a movimentação é um exemplo de:',opcoes:['Kaizen','Retrabalho','Burocracia','Desperdício'],certa:0},{pergunta:'Em qual desperdício se enquadra o retrabalho?',opcoes:['Transporte','Estoque','Espera','Defeitos'],certa:3}] },
  { id:'5s', icone:'cleaning_services', titulo:'Os 5S – Organização', conteudo:'<p>Os <strong>5S</strong> organizam o ambiente de trabalho e criam hábitos que ajudam na segurança, na qualidade e na produtividade.</p><h4>Os cinco sensos</h4><div style="overflow-x:auto"><table class="ct-tabela"><tr><th>Senso</th><th>Significado</th><th>Na prática</th></tr><tr><td><b>1. Seiri</b></td><td>Utilização</td><td>Separar o útil do inútil e descartar o que não é necessário</td></tr><tr><td><b>2. Seiton</b></td><td>Organização</td><td>Um lugar para cada coisa, e cada coisa em seu lugar</td></tr><tr><td><b>3. Seiso</b></td><td>Limpeza</td><td>Manter limpo e eliminar a fonte da sujeira</td></tr><tr><td><b>4. Seiketsu</b></td><td>Padronização</td><td>Criar regras e rotinas para manter os três primeiros</td></tr><tr><td><b>5. Shitsuke</b></td><td>Disciplina</td><td>Cumprir os padrões como hábito</td></tr></table></div><div class="ct-alerta">Os 5S são a base de qualquer melhoria: sem organização e disciplina, os ganhos não se mantêm.</div>', quiz:[{pergunta:'Quantos sensos?',opcoes:['3','5','7','10'],certa:1},{pergunta:'Seiri é:',opcoes:['Limpar','Organizar','Separar útil do inútil','Criar padrões'],certa:2},{pergunta:'Disciplina:',opcoes:['Seiso','Seiketsu','Shitsuke','Seiton'],certa:2},{pergunta:'Seiton significa:',opcoes:['Limpar','Organizar','Padronizar','Disciplina'],certa:1},{pergunta:'Qual senso é o Seiso?',opcoes:['Limpeza','Descarte','Padronização','Disciplina'],certa:0},{pergunta:'Seiketsu é o senso de:',opcoes:['Separar','Limpar','Padronizar','Organizar'],certa:2},{pergunta:'Qual senso trata de cumprir os padrões como hábito?',opcoes:['Seiri','Seiso','Shitsuke','Seiton'],certa:2},{pergunta:'“Um lugar para cada coisa e cada coisa em seu lugar” é o senso de:',opcoes:['Seiton (organização)','Seiri (utilização)','Seiso (limpeza)','Seiketsu (padronização)'],certa:0},{pergunta:'Eliminar a fonte da sujeira faz parte do senso de:',opcoes:['Utilização (Seiri)','Disciplina (Shitsuke)','Limpeza (Seiso)','Padronização (Seiketsu)'],certa:2},{pergunta:'Por que os 5S ajudam na segurança?',opcoes:['Eliminam a necessidade de EPIs','Ambientes organizados reduzem riscos','Dispensam treinamento','Não têm relação com segurança'],certa:1}] },
  { id:'pdca', icone:'cycle', titulo:'PDCA – Planejar, Fazer, Checar, Agir', conteudo:'<p>O <strong>PDCA</strong> (Plan, Do, Check, Act) é um ciclo que estrutura melhorias e resolve problemas de forma organizada e repetível.</p><h4>As quatro etapas</h4><div class="cartilha-destaque"><b>P – Planejar:</b> identificar o problema, definir metas e planejar as ações.<br><b>D – Fazer:</b> executar o plano, em pequena escala se possível.<br><b>C – Checar:</b> verificar os resultados comparando com a meta.<br><b>A – Agir:</b> padronizar o que funcionou ou corrigir o que falhou.</div><h4>Ciclo contínuo</h4><p>Ao final do A, o ciclo recomeça: cada volta deixa o processo melhor que a anterior.</p><div class="cartilha-exemplo"><b>Exemplo:</b> o setor tem muitas paradas por falta de material.<br><b>P:</b> medir as paradas e definir a meta de redução.<br><b>D:</b> testar um novo ponto de abastecimento.<br><b>C:</b> comparar as paradas antes e depois.<br><b>A:</b> se reduziu, padronizar.</div>', quiz:[{pergunta:'PDCA significa?',opcoes:['Planejar, Definir, Controlar, Aplicar','Planejar, Fazer, Checar, Agir','Produzir, Distribuir','Padronizar, Dirigir'],certa:1},{pergunta:'Na etapa C?',opcoes:['Executar','Verificar resultados','Padronizar','Definir metas'],certa:1},{pergunta:'PDCA é ciclo:',opcoes:['Linear','Contínuo','Para gestores','Só produção'],certa:1},{pergunta:'Na etapa P (Plan) se faz:',opcoes:['Executar a ação','Definir metas e planejar','Verificar resultados','Padronizar'],certa:1},{pergunta:'A letra D do PDCA é:',opcoes:['Definir','Decidir','Fazer (executar)','Documentar'],certa:2},{pergunta:'Na etapa A (Act), o resultado bom deve ser:',opcoes:['Esquecido','Escondido','Cancelado','Padronizado'],certa:3},{pergunta:'Comparar os resultados com a meta acontece na etapa:',opcoes:['P (Planejar)','D (Fazer)','C (Checar)','A (Agir)'],certa:2},{pergunta:'Se a ação deu certo, o que fazer na etapa A?',opcoes:['Padronizar','Descartar o resultado','Reiniciar sem registrar','Esconder o plano'],certa:0},{pergunta:'Testar a solução em pequena escala acontece em:',opcoes:['P (Planejar)','D (Fazer)','C (Checar)','A (Agir)'],certa:1},{pergunta:'Ao terminar a etapa A, o ciclo:',opcoes:['Termina para sempre','Vira apenas um relatório','Só se repete uma vez','Recomeça, buscando uma nova melhoria'],certa:3}] },
  { id:'ferramentas', icone:'build', titulo:'Ferramentas da Qualidade', conteudo:'<p>As <strong>ferramentas da qualidade</strong> ajudam a entender problemas, encontrar a causa raiz e decidir o que atacar primeiro.</p><h4>As principais</h4><div style="overflow-x:auto"><table class="ct-tabela"><tr><th>Ferramenta</th><th>Para que serve</th></tr><tr><td><b>Ishikawa</b> (espinha de peixe)</td><td>Organiza as possíveis causas de um problema</td></tr><tr><td><b>5 Porquês</b></td><td>Pergunta “por quê?” várias vezes até chegar à causa raiz</td></tr><tr><td><b>Pareto</b></td><td>Mostra que poucas causas geram a maioria dos problemas (regra 80/20) e ajuda a priorizar</td></tr><tr><td><b>Fluxograma</b></td><td>Desenha as etapas de um processo</td></tr><tr><td><b>Folha de verificação</b></td><td>Registra quantas vezes algo acontece</td></tr><tr><td><b>Histograma</b></td><td>Mostra como os dados se distribuem</td></tr></table></div><div class="cartilha-exemplo"><b>6M do Ishikawa:</b> Método, Máquina, Material, Mão de obra, Meio ambiente e Medição.</div>', quiz:[{pergunta:'Causas raiz:',opcoes:['Pareto','Ishikawa','Fluxograma','5 Porquês'],certa:1},{pergunta:'Ishikawa também é:',opcoes:['Causa e Efeito','Pareto','Controle','Fluxograma'],certa:0},{pergunta:'Priorizar problemas:',opcoes:['5 Porquês','Fluxograma','Pareto','Ishikawa'],certa:2},{pergunta:'O diagrama de Pareto serve para:',opcoes:['Priorizar os problemas mais relevantes','Desenhar o fluxo','Registrar presença','Medir temperatura'],certa:0},{pergunta:'Os 5 Porquês buscam:',opcoes:['Culpados','A causa raiz, perguntando "por quê?" repetidamente','Aumentar prazos','Mais documentos'],certa:1},{pergunta:'O fluxograma representa:',opcoes:['Gastos mensais','Causas e efeitos','As etapas de um processo','Pesos de peças'],certa:2},{pergunta:'Os 6M do Ishikawa são:',opcoes:['Método, Máquina, Material, Mão de obra, Meio ambiente e Medição','Mercado, Marca, Meta, Mídia, Moeda e Mês','Manhã, Meio-dia, Metade, Mais, Menos e Média','Motor, Mola, Metal, Molde, Marcha e Manual'],certa:0},{pergunta:'A regra 80/20 está ligada ao diagrama de:',opcoes:['Fluxo','Pareto','Dispersão','Ishikawa'],certa:1},{pergunta:'Qual ferramenta registra quantas vezes algo acontece?',opcoes:['Fluxograma','Ishikawa','Folha de verificação','5 Porquês'],certa:2},{pergunta:'Os 5 Porquês terminam quando:',opcoes:['Se encontra um culpado','Passa um dia','Se escreve o relatório','Se chega à causa raiz'],certa:3}] },
  { id:'seguranca', icone:'security', titulo:'Segurança do Trabalho', conteudo:'<p>Segurança é <strong>prioridade</strong>: nenhuma tarefa é tão urgente que justifique correr riscos.</p><h4>Atitudes essenciais</h4><div class="cartilha-destaque"> • Usar os <b>EPIs</b> exigidos pela atividade<br> • Manter o ambiente organizado (5S)<br> • Conhecer as rotas de fuga e o ramal de emergência<br> • Reportar riscos e quase-acidentes</div><h4>EPI e EPC</h4><ul><li><b>EPI</b> – Equipamento de Proteção Individual: luvas, óculos, protetor auricular, calçado de segurança. Deve estar em bom estado e ser usado corretamente.</li><li><b>EPC</b> – Equipamento de Proteção Coletiva: protege várias pessoas, como proteções de máquinas e sinalizações.</li></ul><h4>Quase-acidente</h4><p>É um evento que <b>poderia</b> ter causado lesão, mas não causou. Reportar permite corrigir a causa antes que alguém se machuque.</p><div class="ct-alerta"><b>Em caso de emergência:</b> mantenha a calma, acione o ramal de emergência (veja em <b>Ramais Úteis</b>) e siga as orientações da brigada.</div>', quiz:[{pergunta:'Primeira ação ao risco?',opcoes:['Ignorar','Sinalizar','Continuar','Aguardar'],certa:1},{pergunta:'EPI é:',opcoes:['Proteção Individual','Produção Interna','Proteção Integrada','Preventivo Industrial'],certa:0},{pergunta:'Emergência:',opcoes:['Correr','Seguir plano','Aguardar','Filmar'],certa:1},{pergunta:'Quando usar o EPI?',opcoes:['Só em inspeções','Sempre que a atividade exigir','Só com supervisor presente','Nunca em áreas limpas'],certa:1},{pergunta:'Piso molhado sem sinalização deve ser:',opcoes:['Ignorado','Atravessado rápido','Reportado e sinalizado','Coberto com papel'],certa:2},{pergunta:'Por que reportar quase-acidentes?',opcoes:['Para punir alguém','Para prevenir acidentes reais','Para aumentar a papelada','Não é necessário'],certa:1},{pergunta:'EPC significa:',opcoes:['Equipamento de Proteção Coletiva','Equipamento Pessoal de Controle','Evento de Prevenção Contínua','Entrada de Pessoal Controlada'],certa:0},{pergunta:'Um quase-acidente é:',opcoes:['Qualquer acidente leve','Um evento que poderia ter causado lesão, mas não causou','Uma falha de relatório','Um treinamento'],certa:1},{pergunta:'Se o seu EPI estiver danificado, você deve:',opcoes:['Usar assim mesmo','Guardar no armário','Trocar e reportar antes de iniciar a tarefa','Emprestar a um colega'],certa:2},{pergunta:'Em caso de emergência, onde encontrar o ramal certo?',opcoes:['Nas Conquistas','No Backup','Nas Estatísticas','Em Ramais Úteis'],certa:3}] },
  { id:'bpf', icone:'medication', titulo:'Boas Práticas de Fabricação', conteudo:'<p>As <strong>Boas Práticas de Fabricação (BPF)</strong> garantem que os medicamentos sejam produzidos de forma consistente e segura, conforme os padrões de qualidade e a regulamentação da Anvisa.</p><h4>Pilares</h4><div class="cartilha-destaque"> • Higiene e paramentação correta<br> • Controle de processos<br> • Rastreabilidade (lotes)<br> • Documentação</div><h4>Documentação correta (ALCOA)</h4><ul><li><b>A</b>tribuível: quem fez, assinou</li><li><b>L</b>egível</li><li><b>C</b>ontemporâneo: registrado na hora</li><li><b>O</b>riginal</li><li><b>A</b>curado</li></ul><div class="ct-alerta"><b>Regra de ouro:</b> se não foi registrado, não foi feito. Erros se corrigem conforme o procedimento, sem apagar o dado original.</div>', quiz:[{pergunta:'BPF garantem?',opcoes:['Produtividade','Qualidade','Custos','Vendas'],certa:1},{pergunta:'Princípio:',opcoes:['Qualquer roupa','Não registrar','Higiene pessoal','Sem supervisão'],certa:2},{pergunta:'Rastreabilidade:',opcoes:['Velocidade','Origem do lote','Menos pessoas','Sem doc'],certa:1},{pergunta:'BPF significa:',opcoes:['Boas Práticas de Fabricação','Boletim de Produção Final','Base de Processos Fixos','Bom Procedimento Fabril'],certa:0},{pergunta:'A documentação nas BPF serve para:',opcoes:['Ocupar espaço','Evidenciar o que foi feito','Substituir o treinamento','Dispensar controles'],certa:1},{pergunta:'Um erro de registro deve ser corrigido:',opcoes:['Apagando com corretivo','Rasgando a folha','Conforme procedimento, sem apagar o dado original','Ignorando'],certa:2},{pergunta:'No ALCOA, “contemporâneo” significa:',opcoes:['Registrar no momento em que a atividade é feita','Registrar no fim do mês','Registrar só em caso de erro','Registrar a lápis'],certa:0},{pergunta:'Para que serve o número de lote?',opcoes:['Decorar a embalagem','Marcar o turno','Rastrear a origem e o destino do produto','Calcular horas extras'],certa:2},{pergunta:'A paramentação correta serve para:',opcoes:['Substituir o treinamento','Proteger o produto e o colaborador contra contaminação','Economizar água','Padronizar a cor do uniforme'],certa:1},{pergunta:'Qual órgão regula as BPF no Brasil?',opcoes:['Detran','INSS','Anatel','Anvisa'],certa:3}] },
  { id:'sustentabilidade', icone:'eco', titulo:'Sustentabilidade', conteudo:'<p>Sustentabilidade é atender às necessidades de hoje sem comprometer as das próximas gerações. Pequenas atitudes diárias fazem diferença.</p><h4>No dia a dia</h4><div class="cartilha-destaque"> • <b>Energia:</b> desligue luzes e equipamentos sem uso<br> • <b>Água:</b> evite desperdício e comunique vazamentos<br> • <b>Resíduos:</b> separe e descarte corretamente<br> • <b>Papel:</b> imprima só o necessário</div><h4>Os 5R</h4><p><b>Repensar, Recusar, Reduzir, Reutilizar e Reciclar.</b> Reduzir e reutilizar vêm antes de reciclar.</p><h4>Coleta seletiva</h4><div style="overflow-x:auto"><table class="ct-tabela"><tr><th>Cor</th><th>Resíduo</th></tr><tr><td>Azul</td><td>Papel</td></tr><tr><td>Vermelho</td><td>Plástico</td></tr><tr><td>Verde</td><td>Vidro</td></tr><tr><td>Amarelo</td><td>Metal</td></tr><tr><td>Marrom</td><td>Orgânicos</td></tr><tr><td>Cinza</td><td>Não reciclável ou misturado</td></tr></table></div>', quiz:[{pergunta:'Contribui:',opcoes:['Luzes acesas','Resíduos corretos','Água excessiva','Imprimir'],certa:1},{pergunta:'Reduzir beneficia:',opcoes:['Ambiente','Empresa','Todos','Ninguém'],certa:2},{pergunta:'NÃO é sustentável:',opcoes:['Desligar','Reciclar','Torneira pingando','Reutilizar papel'],certa:2},{pergunta:'Qual atitude economiza energia?',opcoes:['Deixar equipamentos ligados','Desligar luzes e equipamentos sem uso','Aumentar a iluminação','Abrir janelas com o ar ligado'],certa:1},{pergunta:'Reduzir a impressão ajuda a:',opcoes:['Aumentar resíduos','Elevar o consumo','Gastar menos papel e recursos','Nada'],certa:2},{pergunta:'Resíduo reciclável deve ir para:',opcoes:['O lixo comum','A coleta seletiva correta','A queima','A gaveta'],certa:1},{pergunta:'Na coleta seletiva, qual cor identifica o papel?',opcoes:['Azul','Vermelho','Verde','Amarelo'],certa:0},{pergunta:'Na coleta seletiva, qual cor identifica o vidro?',opcoes:['Azul','Amarelo','Vermelho','Verde'],certa:3},{pergunta:'Entre os 5R, o que vem antes de reciclar?',opcoes:['Descartar','Reduzir e reutilizar','Queimar','Misturar os resíduos'],certa:1},{pergunta:'Ao ver um vazamento de água, você deve:',opcoes:['Ignorar','Esperar secar','Comunicar para que seja corrigido','Cobrir com papel'],certa:2}] },
  { id:'compliance', icone:'gavel', titulo:'Compliance – Ética', conteudo:'<p><strong>Compliance</strong> é agir de acordo com as leis, as normas internas e os princípios éticos, em todas as relações de trabalho.</p><h4>Temas principais</h4><div class="cartilha-destaque"> • <b>Código de Conduta:</b> orienta como agir<br> • <b>Conflito de interesses:</b> quando um interesse pessoal interfere na decisão profissional<br> • <b>Anticorrupção:</b> não oferecer nem aceitar vantagens indevidas<br> • <b>LGPD:</b> proteção de dados pessoais<br> • <b>Canal de Denúncia:</b> relato de condutas antiéticas</div><h4>LGPD na prática</h4><ul><li>Acesse apenas os dados de que precisa para trabalhar</li><li>Não compartilhe dados pessoais sem autorização</li><li>Proteja senhas e documentos</li></ul><div class="ct-alerta"><b>Na dúvida, pergunte.</b> Use o Canal de Denúncia para relatar condutas antiéticas; quem relata de boa-fé não pode sofrer retaliação.</div>', quiz:[{pergunta:'Compliance é?',opcoes:['Cargo','Regras éticas','Treinamento','Ferramenta'],certa:1},{pergunta:'Presente de fornecedor:',opcoes:['Aceitar','Recusar e reportar','Aceitar pequeno','Dividir'],certa:1},{pergunta:'Quem segue?',opcoes:['Diretoria','RH','Todos','Fornecedores'],certa:2},{pergunta:'A LGPD trata de:',opcoes:['Proteção de dados pessoais','Segurança contra incêndio','Escala de turnos','Uniformes'],certa:0},{pergunta:'Conflito de interesses ocorre quando:',opcoes:['Duas equipes se reúnem','Há troca de turma','Interesse pessoal interfere na decisão profissional','Chega uma máquina nova'],certa:2},{pergunta:'O Canal de Denúncia serve para:',opcoes:['Pedir férias','Reportar condutas antiéticas','Trocar escala','Pedir uniforme'],certa:1},{pergunta:'A Lei Anticorrupção proíbe:',opcoes:['Trabalhar em equipe','Oferecer ou aceitar vantagem indevida','Cumprir metas','Participar de treinamentos'],certa:1},{pergunta:'Ao lidar com dados pessoais, o correto é:',opcoes:['Compartilhar com quem pedir','Guardar em qualquer arquivo','Acessar só o necessário para o trabalho','Publicar em grupos de mensagem'],certa:2},{pergunta:'Se tiver dúvida sobre uma conduta, o melhor é:',opcoes:['Perguntar à área responsável antes de agir','Agir e ver o que acontece','Esperar alguém reclamar','Ignorar a dúvida'],certa:0},{pergunta:'O Código de Conduta serve para:',opcoes:['Calcular a escala','Controlar o estoque','Registrar anotações','Orientar como agir de forma ética'],certa:3}] },
  { id:'incendio', icone:'local_fire_department', titulo:'Prevenção de Incêndios', conteudo:'<p>Em uma indústria farmacêutica há materiais inflamáveis e equipamentos elétricos, por isso prevenir é essencial.</p><h4>Classes de incêndio</h4><div style="overflow-x:auto"><table class="ct-tabela"><tr><th>Classe</th><th>Material</th></tr><tr><td><b>A</b></td><td>Sólidos comuns, como papel e madeira</td></tr><tr><td><b>B</b></td><td>Líquidos inflamáveis</td></tr><tr><td><b>C</b></td><td>Equipamentos elétricos energizados (<b>NUNCA água</b>)</td></tr><tr><td><b>D</b></td><td>Metais</td></tr><tr><td><b>K</b></td><td>Óleos e gorduras</td></tr></table></div><h4>Método PASS</h4><div class="cartilha-destaque"><b>P</b>uxar o pino<br><b>A</b>pontar para a base do fogo<br><b>A</b>pertar o gatilho<br><b>V</b>arrer de um lado a outro</div><h4>Em caso de incêndio</h4><ul><li>Acione o alarme e o ramal de emergência</li><li>Se não houver risco, tente controlar o fogo com o extintor adequado</li><li>Abandone a área pela rota de fuga e siga ao ponto de encontro</li><li><b>Nunca use o elevador</b></li></ul><div class="ct-alerta"><b>Prevenção:</b> não bloqueie extintores, hidrantes e saídas; mantenha as áreas limpas e organizadas.</div>', quiz:[{pergunta:'Classe C (elétrico) NUNCA:',opcoes:['CO₂','Pó','Água','Pó Especial'],certa:2},{pergunta:'PASS significa?',opcoes:['Puxar, Apontar, Apertar, Varrer','Parar, Avaliar','Prevenir, Atuar','Pegar, Arremessar'],certa:0},{pergunta:'Área estéril:',opcoes:['Pó','Água','CO₂','Espuma'],certa:2},{pergunta:'Classe B envolve:',opcoes:['Sólidos comuns','Metais','Líquidos inflamáveis','Equipamentos elétricos'],certa:2},{pergunta:'Incêndio em gorduras é classe:',opcoes:['A','C','D','K'],certa:3},{pergunta:'O primeiro passo do PASS é:',opcoes:['Puxar o pino','Apontar','Apertar','Varrer'],certa:0},{pergunta:'A classe A de incêndio envolve:',opcoes:['Líquidos inflamáveis','Sólidos comuns, como papel e madeira','Equipamentos elétricos','Metais'],certa:1},{pergunta:'Em caso de incêndio, o elevador deve ser:',opcoes:['Usado, por ser mais rápido','Usado apenas se estiver vazio','Evitado: use sempre as escadas','Reservado aos gestores'],certa:2},{pergunta:'Qual destes itens nunca deve ser bloqueado?',opcoes:['Extintores, hidrantes e saídas','Apenas a copa','Apenas armários','Nenhum deles'],certa:0},{pergunta:'Depois de acionar o alarme e deixar a área, você vai para:',opcoes:['O posto de trabalho','O ponto de encontro','A porta do prédio','O estacionamento, sem avisar'],certa:1}] }
];

const CART_META = {
  'comousar': { g:'inicio', r:'Escala, anotações, férias, pedidos, backup e atalhos do menu.' },
  'kaizen': { g:'melhoria', r:'Cultura de pequenas melhorias diárias, feitas por todos.' },
  '5s': { g:'melhoria', r:'Cinco sensos para um ambiente organizado, limpo e seguro.' },
  'pdca': { g:'melhoria', r:'Ciclo de quatro etapas para resolver problemas e manter resultados.' },
  'ferramentas': { g:'melhoria', r:'Ishikawa, 5 Porquês, Pareto e fluxograma para achar causas e priorizar.' },
  'seguranca': { g:'seguranca', r:'EPIs, riscos, quase-acidentes e atitudes seguras no dia a dia.' },
  'incendio': { g:'seguranca', r:'Classes de fogo, extintores, método PASS e rota de fuga.' },
  'bpf': { g:'seguranca', r:'Higiene, processos, rastreabilidade e documentação na fabricação.' },
  'compliance': { g:'cultura', r:'Ética, Código de Conduta, LGPD e Canal de Denúncia.' },
  'sustentabilidade': { g:'cultura', r:'Energia, água, resíduos e consumo consciente.' },
};
const CART_GRUPOS = [
  { id:'inicio', nome:'Primeiros passos' },
  { id:'melhoria', nome:'Melhoria contínua' },
  { id:'seguranca', nome:'Segurança e qualidade' },
  { id:'cultura', nome:'Cultura e responsabilidade' }
];
cartilhasData.forEach(function (c) { const m = CART_META[c.id] || { g:'inicio', r:'' }; c.grupo = m.g; c.resumo = m.r; });

let cartilhaAtiva = null;          // null = biblioteca; id = leitura
let ctQuiz = null;                 // { id, i, acertos, res:[], sel, estado:'pergunta'|'resposta'|'fim' }
let cartilhasLidas = getJSON('braun_cartilhas_lidas', []);
let quizOk = getJSON('braun_quiz_ok', []);          // acertos únicos: 'cartilha:indice'
let quizMelhor = getJSON('braun_quiz_melhor', {});  // melhor nota por cartilha
let quizzesAcertados = parseInt(getStorageValue('braun_quizzes_acertados') || '0', 10) || 0;

function openCartilhas() { closeHamburger(); renderCartilhas(); focusModal('cartilhasCard'); }
function abrirCartilha(id) { cartilhaAtiva = id; ctQuiz = null; renderCartilhas(); const c = document.getElementById('cartilhasCard'); if (c) c.scrollTop = 0; }
function voltarBibliotecaCartilhas() { cartilhaAtiva = null; ctQuiz = null; renderCartilhas(); const c = document.getElementById('cartilhasCard'); if (c) c.scrollTop = 0; }
function cartilhaPorId(id) { return cartilhasData.filter(function (c) { return c.id === id; })[0] || null; }
function ctLida(id) { return cartilhasLidas.indexOf(id) > -1; }
function totalPerguntas() { return cartilhasData.reduce(function (n, c) { return n + c.quiz.length; }, 0); }
function minutosLeitura(c) {
  const t = String(c.conteudo).replace(/<[^>]+>/g, ' ');
  return Math.max(1, Math.round(t.split(/\s+/).filter(Boolean).length / 150));
}
function nomeGrupo(id) { const g = CART_GRUPOS.filter(function (x) { return x.id === id; })[0]; return g ? g.nome : ''; }
function icoStatus(nome, anim, cor) { return '<span class="pg-ico big" style="background:' + cor + '"><span class="material-symbols-outlined ' + anim + '" aria-hidden="true">' + nome + '</span></span>'; }
function icoCt(nome) { return '<span class="material-symbols-outlined" aria-hidden="true">' + nome + '</span>'; }

function renderCartilhas(manterScroll) {
  const card = document.getElementById('cartilhasCard'); if (!card) return;
  const y = card.scrollTop;
  const lista = document.getElementById('ctLista'), leitura = document.getElementById('ctLeitura');
  const voltar = card.querySelector('.modal-x');
  if (voltar) voltar.setAttribute('data-action', cartilhaAtiva ? 'cartilha-lista' : 'close-modals');
  if (cartilhaAtiva && cartilhaPorId(cartilhaAtiva)) {
    lista.classList.add('ct-oculto'); leitura.classList.remove('ct-oculto');
    renderCartilhaLeitura(cartilhaPorId(cartilhaAtiva));
  } else {
    cartilhaAtiva = null;
    leitura.classList.add('ct-oculto'); lista.classList.remove('ct-oculto');
    renderCartilhasLista();
  }
  if (manterScroll) card.scrollTop = y;
}

function renderCartilhasLista() {
  const tot = cartilhasData.length, lidas = cartilhasLidas.length, pct = Math.round((lidas / tot) * 100);
  const el = document.getElementById('ctResumo');
  el.innerHTML =
    '<div class="ct-stats">' +
      '<div class="ct-stat"><b>' + lidas + '/' + tot + '</b><span>Lidas</span></div>' +
      '<div class="ct-stat"><b>' + quizOk.length + '/' + totalPerguntas() + '</b><span>Acertos no quiz</span></div>' +
      '<div class="ct-stat"><b>' + pct + '%</b><span>Progresso</span></div>' +
    '</div>' +
    '<div class="ct-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progresso de leitura"><i style="width:' + pct + '%"></i></div>';
  const prox = cartilhasData.filter(function (c) { return !ctLida(c.id); })[0];
  const cont = document.getElementById('ctContinuar');
  cont.innerHTML = prox
    ? '<button type="button" class="ct-continuar" data-ct="abrir" data-cart="' + prox.id + '"><span class="ct-c-ico">' + icoCt(lidas ? 'play_arrow' : 'rocket_launch') + '</span><span><small>' + (lidas ? 'Continuar de onde parou' : 'Comece por aqui') + '</small><strong>' + prox.titulo + '</strong></span></button>'
    : '<div class="ct-parabens">' + icoCt('emoji_events') + '<span><b>Parabéns!</b> Você concluiu todas as cartilhas.</span></div>';
  verificarCartaoHonra(false);
  const hh = document.getElementById('ctHonra'); if (hh) hh.innerHTML = htmlCtHonra();
  const g = document.getElementById('ctGrupos');
  g.innerHTML = CART_GRUPOS.map(function (gr) {
    const itens = cartilhasData.filter(function (c) { return c.grupo === gr.id; });
    if (!itens.length) return '';
    const l = itens.filter(function (c) { return ctLida(c.id); }).length;
    return '<div class="ct-grupo-titulo"><span>' + gr.nome + '</span><span>' + l + '/' + itens.length + '</span></div>' +
      itens.map(function (c) {
        const lida = ctLida(c.id), melhor = quizMelhor[c.id];
        return '<button type="button" class="ct-card' + (lida ? ' lida' : '') + '" data-ct="abrir" data-cart="' + c.id + '">' +
          '<span class="ct-card-icon">' + icoCt(c.icone) + '</span>' +
          '<span class="ct-card-body">' +
            '<span class="ct-card-titulo">' + c.titulo + '</span>' +
            '<span class="ct-card-resumo">' + c.resumo + '</span>' +
            '<span class="ct-card-meta"><span>' + icoCt('schedule') + minutosLeitura(c) + ' min</span><span>' + icoCt('quiz') + c.quiz.length + ' perguntas</span>' +
              (melhor !== undefined ? '<span>' + icoCt('military_tech') + 'Melhor: ' + melhor + '/' + c.quiz.length + '</span>' : '') + '</span>' +
          '</span>' +
          '<span class="ct-card-status">' + (lida ? icoCt('check_circle') + 'Lida' : icoCt('chevron_right')) + '</span>' +
        '</button>';
      }).join('');
  }).join('');
}

function renderCartilhaLeitura(c) {
  const lida = ctLida(c.id), melhor = quizMelhor[c.id];
  const i = cartilhasData.indexOf(c), prox = cartilhasData[i + 1] || null;
  document.getElementById('ctLeitura').innerHTML =
    '<div class="ct-eyebrow">' + nomeGrupo(c.grupo) + '</div>' +
    '<h2 class="ct-leitura-titulo">' + icoCt(c.icone) + '<span>' + c.titulo + '</span></h2>' +
    '<div class="ct-leitura-meta"><span class="ct-chip ' + (lida ? 'lida' : 'nova') + '">' + (lida ? 'Lida' : 'Não lida') + '</span>' +
      '<span>' + icoCt('schedule') + minutosLeitura(c) + ' min de leitura</span><span>' + icoCt('quiz') + c.quiz.length + ' perguntas</span>' +
      (melhor !== undefined ? '<span>' + icoCt('military_tech') + 'Melhor: ' + melhor + '/' + c.quiz.length + '</span>' : '') + '</div>' +
    '<div class="cartilha-conteudo">' + c.conteudo + '</div>' +
    '<section class="ct-quiz" id="ctQuiz" aria-live="polite"></section>' +
    '<button type="button" class="ct-btn ' + (lida ? 'secundario' : 'roxo') + '" data-ct="marcar" data-cart="' + c.id + '">' + icoCt(lida ? 'undo' : 'check_circle') + (lida ? 'Desmarcar como lida' : 'Marcar como lida') + '</button>' +
    (prox ? '<button type="button" class="ct-btn secundario" data-ct="abrir" data-cart="' + prox.id + '">Próxima: ' + prox.titulo.split('–')[0].trim() + icoCt('arrow_forward') + '</button>' : '') +
    '<button type="button" class="ct-btn texto" data-ct="lista">' + icoCt('apps') + 'Ver todas as cartilhas</button>';
  renderCtQuiz();
}

/* ---------- Quiz por etapas ---------- */
function renderCtQuiz() {
  const box = document.getElementById('ctQuiz'); if (!box) return;
  const c = cartilhaPorId(cartilhaAtiva); if (!c) return;
  const n = c.quiz.length;
  if (!ctQuiz) {
    const melhor = quizMelhor[c.id];
    box.innerHTML = '<div class="ct-eyebrow">Quiz</div><h3 class="ct-quiz-titulo">Teste seus conhecimentos</h3>' +
      '<p class="ct-quiz-txt">' + n + ' perguntas sobre este tema.' + (melhor !== undefined ? ' Seu melhor resultado: <b>' + melhor + '/' + n + '</b>.' : '') + '</p>' +
      '<button type="button" class="ct-btn primario" data-ct="quiz-iniciar">' + icoCt('play_arrow') + (melhor !== undefined ? 'Refazer quiz' : 'Iniciar quiz') + '</button>';
    return;
  }
  const seg = function () {
    let h = '<div class="ct-quiz-seg" aria-hidden="true">';
    for (let k = 0; k < n; k++) {
      const cl = ctQuiz.res[k] === true ? 'ok' : ctQuiz.res[k] === false ? 'erro' : (k === ctQuiz.i && ctQuiz.estado !== 'fim' ? 'atual' : '');
      h += '<i class="' + cl + '"></i>';
    }
    return h + '</div>';
  };
  if (ctQuiz.estado === 'fim') {
    const pct = Math.round((ctQuiz.acertos / n) * 100);
    const msg = pct >= 90 ? 'Excelente! Você domina o tema.' : pct >= 70 ? 'Muito bom! Falta pouco para a nota máxima.' : pct >= 50 ? 'Bom começo. Releia os pontos principais e tente de novo.' : 'Releia a cartilha com calma e refaça o quiz.';
    box.innerHTML = '<div class="ct-eyebrow">Resultado</div>' + seg() +
      '<div class="ct-resultado"><div class="nota">' + ctQuiz.acertos + '/' + n + '</div><p>' + msg + '</p></div>' +
      '<button type="button" class="ct-btn primario" data-ct="quiz-refazer">' + icoCt('replay') + 'Refazer quiz</button>';
    return;
  }
  const q = c.quiz[ctQuiz.i], resp = ctQuiz.estado === 'resposta';
  let ops = '';
  q.opcoes.forEach(function (op, oi) {
    let cl = 'quiz-opcao';
    if (resp) { cl += ' desabilitada'; if (oi === q.certa) cl += ' certa'; else if (oi === ctQuiz.sel) cl += ' errada'; }
    ops += '<button type="button" class="' + cl + '" data-ct="quiz-opcao" data-o="' + oi + '"' + (resp ? ' disabled' : '') + '>' + op + '</button>';
  });
  let fb = '';
  if (resp) {
    const ok = ctQuiz.sel === q.certa;
    fb = '<div class="quiz-feedback ' + (ok ? 'certo' : 'errado') + '">' + (ok ? 'Correto!' : 'Incorreto. A resposta certa é: ' + q.opcoes[q.certa]) + '</div>' +
      '<button type="button" class="ct-btn primario" data-ct="quiz-proxima">' + (ctQuiz.i + 1 < n ? 'Próxima pergunta' : 'Ver resultado') + icoCt('arrow_forward') + '</button>';
  }
  box.innerHTML = '<div class="ct-quiz-topo"><span class="ct-eyebrow">Quiz</span><span class="ct-quiz-pos">Pergunta ' + (ctQuiz.i + 1) + ' de ' + n + '</span></div>' + seg() +
    '<div class="quiz-pergunta">' + q.pergunta + '</div><div class="quiz-opcoes">' + ops + '</div>' + fb;
}
function iniciarCtQuiz() { ctQuiz = { id: cartilhaAtiva, i: 0, acertos: 0, res: [], sel: -1, estado: 'pergunta' }; renderCtQuiz(); const b = document.getElementById('ctQuiz'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'start' }); }
function registrarAcertoUnico(id, qi) {
  const k = id + ':' + qi;
  if (quizOk.indexOf(k) > -1) return;
  quizOk.push(k); setStorageValue('braun_quiz_ok', JSON.stringify(quizOk));
  quizzesAcertados++; setStorageValue('braun_quizzes_acertados', quizzesAcertados);
  if (quizzesAcertados === 10) salvarConquista('quiz_master');
}
function responderCtQuiz(oi) {
  if (!ctQuiz || ctQuiz.estado !== 'pergunta') return;
  const c = cartilhaPorId(ctQuiz.id); if (!c) return;
  const ok = oi === c.quiz[ctQuiz.i].certa;
  ctQuiz.estado = 'resposta'; ctQuiz.sel = oi; ctQuiz.res[ctQuiz.i] = ok;
  if (ok) { ctQuiz.acertos++; registrarAcertoUnico(c.id, ctQuiz.i); }
  renderCtQuiz();
}
function proximaCtPergunta() {
  if (!ctQuiz || ctQuiz.estado !== 'resposta') return;
  const c = cartilhaPorId(ctQuiz.id); if (!c) return;
  if (ctQuiz.i + 1 < c.quiz.length) { ctQuiz.i++; ctQuiz.estado = 'pergunta'; ctQuiz.sel = -1; }
  else {
    ctQuiz.estado = 'fim';
    if (quizMelhor[c.id] === undefined || ctQuiz.acertos > quizMelhor[c.id]) { quizMelhor[c.id] = ctQuiz.acertos; setStorageValue('braun_quiz_melhor', JSON.stringify(quizMelhor)); }
    verificarCartaoHonra(true);
  }
  renderCtQuiz();
  const b = document.getElementById('ctQuiz'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'start' });
}

function toggleCartilhaLida(id) {
  const i = cartilhasLidas.indexOf(id);
  if (i > -1) cartilhasLidas.splice(i, 1);
  else {
    cartilhasLidas.push(id);
    if (cartilhasLidas.length === 1) salvarConquista('primeiro_passo');
    if (cartilhasLidas.length === 5) salvarConquista('leitor_dedicado');
    if (cartilhasLidas.length === cartilhasData.length) salvarConquista('expert_braun');
  }
  setStorageValue('braun_cartilhas_lidas', JSON.stringify(cartilhasLidas));
  if (i === -1) verificarCartaoHonra(true);
  renderCartilhas(true); atualizarNovidadesUI();
}
function bindCartilhas() {
  const card = document.getElementById('cartilhasCard'); if (!card) return;
  card.addEventListener('click', function (e) {
    const el = e.target.closest('[data-ct]'); if (!el || !card.contains(el)) return;
    const a = el.getAttribute('data-ct');
    if (a === 'abrir') abrirCartilha(el.getAttribute('data-cart'));
    else if (a === 'marcar') toggleCartilhaLida(el.getAttribute('data-cart'));
    else if (a === 'lista') voltarBibliotecaCartilhas();
    else if (a === 'quiz-iniciar' || a === 'quiz-refazer') iniciarCtQuiz();
    else if (a === 'quiz-opcao') responderCtQuiz(parseInt(el.getAttribute('data-o'), 10));
    else if (a === 'quiz-proxima') proximaCtPergunta();
  });
}


/* ============================================================
   20b) CARTÃO DE HONRA
   Quem lê as cartilhas e faz todos os quizzes ganha o Selo Kaizen (bronze, prata ou ouro,
   conforme o % de acertos) e um cartão em imagem para salvar ou compartilhar. Tudo é gerado
   no próprio aparelho (canvas): nada é enviado para servidor.
   ============================================================ */
const HONRA_PRATA = 70, HONRA_OURO = 90;
const HONRA_NIVEL = { bronze: 'Bronze', prata: 'Prata', ouro: 'Ouro' };
const HONRA_PALETA = {
  ouro:   { c1: '#FFF1B8', c2: '#F0C040', c3: '#B8860B', c4: '#6B4A00', txt: '#5A3D00' },
  prata:  { c1: '#FFFFFF', c2: '#D5DCE0', c3: '#8F9BA3', c4: '#4F5A61', txt: '#37434A' },
  bronze: { c1: '#FFD3AE', c2: '#D9893F', c3: '#9A5522', c4: '#5E2F0E', txt: '#4A2409' }
};

function honraStatus() {
  const tot = cartilhasData.length;
  const lidas = cartilhasData.filter(function (c) { return ctLida(c.id); }).length;
  const quizzes = cartilhasData.filter(function (c) { return quizMelhor[c.id] !== undefined; }).length;
  const perg = totalPerguntas();
  const acertos = cartilhasData.reduce(function (n, c) { return n + (quizMelhor[c.id] || 0); }, 0);
  const pct = perg ? Math.round((acertos / perg) * 100) : 0;
  const nivel = pct >= HONRA_OURO ? 'ouro' : pct >= HONRA_PRATA ? 'prata' : 'bronze';
  return { tot: tot, lidas: lidas, quizzes: quizzes, perg: perg, acertos: acertos, pct: pct, nivel: nivel, ok: lidas === tot && quizzes === tot };
}
function hojeLocalISO() {
  const d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function dataBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : (function () { const x = hojeLocalISO().split('-'); return x[2] + '/' + x[1] + '/' + x[0]; })();
}
// Libera a conquista (uma única vez). abrir = abre o cartão com confete logo depois do aviso.
function verificarCartaoHonra(abrir, silencioso) {
  if (!honraStatus().ok) return;
  if (getConquistas().indexOf('cartao_honra') > -1) return;
  if (!getStorageValue('braun_honra_data')) setStorageValue('braun_honra_data', hojeLocalISO());
  if (silencioso) { const l = getConquistas(); l.push('cartao_honra'); setStorageValue('braun_conquistas', JSON.stringify(l)); return; }
  salvarConquista('cartao_honra');
  if (abrir) setTimeout(function () { openHonra(true); }, 2300);
}
function htmlCtHonra() {
  const s = honraStatus();
  if (s.ok) {
    return '<button type="button" class="ct-honra liberado" data-action="open-honra"><span class="ct-honra-ico">' + icoCt('military_tech') + '</span>' +
      '<span style="flex:1;"><small>Cartão de Honra liberado</small><strong>Selo digital Kaizen · ' + HONRA_NIVEL[s.nivel] + '</strong></span>' + icoCt('chevron_right') + '</button>';
  }
  const feitos = s.lidas + s.quizzes, total = s.tot * 2, pct = Math.round((feitos / total) * 100);
  return '<div class="ct-honra"><span class="ct-honra-ico">' + icoCt('lock') + '</span><span style="flex:1;"><small>Cartão de Honra</small>' +
    '<strong>Leia as ' + s.tot + ' cartilhas e faça os quizzes para ganhar seu selo digital</strong>' +
    '<div class="ct-honra-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progresso para o Cartão de Honra"><i style="width:' + pct + '%"></i></div>' +
    '<small style="margin-top:6px;text-transform:none;letter-spacing:0;">' + feitos + ' de ' + total + ' etapas (leituras + quizzes)</small></span></div>';
}

function honraNomeColab() { return (getStorageValue('braun_nome_completo') || '').trim(); }
function honraTurmaTxt() {
  const t = (getStorageValue('braun_turma_perfil') || '').trim(), st = (getStorageValue('braun_setor') || '').trim();
  return [t ? 'Turma ' + t : '', st].filter(Boolean).join(' · ');
}
function honraLinhaProg(rotulo, a, b) {
  const p = b ? Math.round((a / b) * 100) : 0;
  return '<div style="margin-top:16px;"><div style="display:flex;justify-content:space-between;font-weight:800;font-size:0.92rem;"><span>' + rotulo + '</span><span>' + a + '/' + b + '</span></div>' +
    '<div class="ct-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p + '" aria-label="' + rotulo + '"><i style="width:' + p + '%"></i></div></div>';
}
function openHonra(confete) {
  closeHamburger();
  renderHonra();
  if (confete) document.querySelectorAll('[data-conq-toast]').forEach(function (t) { t.remove(); });
  focusModal('honraCard');
  if (confete && honraStatus().ok) soltarConfeteHonra();
}
function renderHonra() {
  const box = document.getElementById('honraConteudo'); if (!box) return;
  const s = honraStatus();
  if (!s.ok) {
    box.innerHTML = '<p class="pg-lead">Leia as ' + s.tot + ' cartilhas e faça o quiz de cada uma para liberar seu Cartão de Honra e o selo digital Kaizen.</p>' +
      honraLinhaProg('Cartilhas lidas', s.lidas, s.tot) + honraLinhaProg('Quizzes feitos', s.quizzes, s.tot) +
      '<button type="button" class="ct-btn primario" data-action="open-cartilhas">' + icoCt('menu_book') + 'Ir para as cartilhas</button>';
    return;
  }
  const nome = honraNomeColab();
  box.innerHTML =
    '<p class="pg-lead">Você concluiu as ' + s.tot + ' cartilhas e todos os quizzes. Seu selo digital: <b>Kaizen · ' + HONRA_NIVEL[s.nivel] + '</b> (' + s.pct + '% de acertos).' +
      (s.nivel !== 'ouro' ? ' Refazer os quizzes e melhorar a nota pode subir o nível do selo.' : '') + '</p>' +
    '<p class="honra-nota" style="margin:0 2px 4px;text-align:left;">É um selo <b>digital</b>, um reconhecimento simbólico do app: não há objeto nem prêmio físico.</p>' +
    (nome ? '' : '<div class="pg-card" style="align-items:center;"><span class="pg-ico roxo"><span class="material-symbols-outlined" aria-hidden="true">badge</span></span><div><p>Para seu nome aparecer no cartão, preencha o <b>Meu Perfil</b>.</p><button type="button" class="ct-btn secundario" style="margin-top:8px;padding:10px 14px;" data-action="open-perfil">Abrir Meu Perfil</button></div></div>') +
    '<canvas id="honraCanvas" class="honra-prev" width="1080" height="1350" role="img" aria-label="Prévia do seu Cartão de Honra"></canvas>' +
    '<label class="honra-opt"><input type="checkbox" id="honraTurma"' + (getStorageValue('braun_honra_turma') === '1' ? ' checked' : '') + '> Mostrar minha turma e setor no cartão</label>' +
    '<button type="button" class="ct-btn primario" data-action="honra-compartilhar">' + icoCt('share') + 'Compartilhar com a turma</button>' +
    '<button type="button" class="ct-btn secundario" data-action="honra-salvar">' + icoCt('download') + 'Salvar imagem</button>' +
    '<p class="honra-nota">Reconhecimento digital do Braun OnLine. Não substitui o registro oficial de treinamento.</p>';
  const chk = document.getElementById('honraTurma');
  if (chk) chk.addEventListener('change', function () { setStorageValue('braun_honra_turma', chk.checked ? '1' : '0'); pintarHonra(); });
  pintarHonra();
}
function honraFontes() {
  try {
    if (document.fonts && document.fonts.load) {
      return Promise.all([document.fonts.load('800 40px Inter'), document.fonts.load('700 30px Inter'), document.fonts.load('500 30px Inter')]).catch(function () {});
    }
  } catch (e) {}
  return Promise.resolve();
}
function pintarHonra() {
  const cv = document.getElementById('honraCanvas'); if (!cv) return;
  honraFontes().then(function () {
    const c2 = document.getElementById('honraCanvas'); if (!c2) return;
    const s = honraStatus(), chk = document.getElementById('honraTurma');
    desenharCartaoHonra(c2, {
      nivel: s.nivel, nome: honraNomeColab() || 'Colaborador(a) Braun', tot: s.tot, pct: s.pct,
      data: dataBR(getStorageValue('braun_honra_data')), turma: (chk && chk.checked) ? honraTurmaTxt() : ''
    });
  });
}

/* ---- desenho do cartão (canvas 1080x1350, formato vertical bom para WhatsApp e stories) ---- */
function honraCaminho(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function honraTextoEspacado(ctx, txt, cx, y, esp) {
  const chars = Array.from(txt); let total = 0;
  const ws = chars.map(function (ch) { const m = ctx.measureText(ch).width; total += m + esp; return m; });
  total -= esp; let x = cx - total / 2; const alinhamento = ctx.textAlign; ctx.textAlign = 'left';
  chars.forEach(function (ch, i) { ctx.fillText(ch, x, y); x += ws[i] + esp; });
  ctx.textAlign = alinhamento;
}
function honraLarguraEspacada(ctx, txt, esp) {
  const chars = Array.from(txt); let t = 0; chars.forEach(function (ch) { t += ctx.measureText(ch).width + esp; }); return t - esp;
}
function honraTextoArco(ctx, txt, cx, cy, r, centro, esp, embaixo) {
  const chars = Array.from(txt), ws = chars.map(function (ch) { return ctx.measureText(ch).width; });
  const total = ws.reduce(function (a, b) { return a + b; }, 0) + esp * (chars.length - 1);
  let ang = embaixo ? centro + (total / r) / 2 : centro - (total / r) / 2;
  chars.forEach(function (ch, i) {
    const meio = (ws[i] / 2) / r;
    ang += embaixo ? -meio : meio;
    ctx.save(); ctx.translate(cx + r * Math.cos(ang), cy + r * Math.sin(ang));
    ctx.rotate(embaixo ? ang - Math.PI / 2 : ang + Math.PI / 2);
    ctx.textAlign = 'center'; ctx.fillText(ch, 0, 0); ctx.restore();
    ang += embaixo ? -(meio + esp / r) : (meio + esp / r);
  });
}
function honraAjustarFonte(ctx, txt, peso, max, min, largMax, ff) {
  let t = max; ctx.font = peso + ' ' + t + 'px ' + ff;
  while (t > min && ctx.measureText(txt).width > largMax) { t -= 2; ctx.font = peso + ' ' + t + 'px ' + ff; }
  return t;
}
function honraLogo() {
  const svg = document.querySelector('.brand-logo-svg'); if (!svg) return null;
  const g = svg.querySelector('g'); if (!g) return null;
  const paths = [], rects = [];
  g.querySelectorAll('path').forEach(function (p) { try { paths.push(new Path2D(p.getAttribute('d'))); } catch (e) {} });
  g.querySelectorAll('rect').forEach(function (r) {
    rects.push([parseFloat(r.getAttribute('x')) || 0, parseFloat(r.getAttribute('y')) || 0, parseFloat(r.getAttribute('width')) || 0, parseFloat(r.getAttribute('height')) || 0]);
  });
  return paths.length ? { paths: paths, rects: rects } : null;
}
function desenharCartaoHonra(cv, o) {
  const W = 1080, H = 1350, ctx = cv.getContext('2d'), P = HONRA_PALETA[o.nivel] || HONRA_PALETA.bronze;
  const FF = "Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const cx = W / 2, cy = 585, R = 168;
  ctx.clearRect(0, 0, W, H); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';

  // fundo
  let g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#00B887'); g.addColorStop(0.55, '#008F66'); g.addColorStop(1, '#00533C');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(cx, 330, 40, cx, 330, 760);
  g.addColorStop(0, 'rgba(255,255,255,0.24)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 2;
  [300, 430, 560, 690, 820].forEach(function (r) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); });

  // molduras
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2; honraCaminho(ctx, 34, 34, W - 68, H - 68, 36); ctx.stroke();
  g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, P.c1); g.addColorStop(0.5, P.c3); g.addColorStop(1, P.c2);
  ctx.strokeStyle = g; ctx.lineWidth = 4; honraCaminho(ctx, 54, 54, W - 108, H - 108, 26); ctx.stroke();

  // logo
  const lg = honraLogo(), lw = 330;
  if (lg) {
    const sc = lw / 148; ctx.save(); ctx.translate((W - lw) / 2, 100); ctx.scale(sc, sc); ctx.fillStyle = '#FFFFFF';
    lg.paths.forEach(function (p) { ctx.fill(p); }); lg.rects.forEach(function (r) { ctx.fillRect(r[0], r[1], r[2], r[3]); });
    ctx.restore();
  } else { ctx.fillStyle = '#fff'; ctx.font = '900 54px ' + FF; ctx.fillText('B|BRAUN', cx, 150); }

  // títulos
  ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.font = '700 26px ' + FF;
  honraTextoEspacado(ctx, 'BRAUN ONLINE  ·  CARTILHAS', cx, 224, 7);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '800 80px ' + FF;
  let esp = 5; while (honraLarguraEspacada(ctx, 'CARTÃO DE HONRA', esp) > 880 && esp > 0) esp--;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  honraTextoEspacado(ctx, 'CARTÃO DE HONRA', cx, 306, esp); ctx.restore();

  // fitas (atrás da medalha)
  [-1, 1].forEach(function (lado) {
    ctx.save(); ctx.translate(cx + lado * 72, cy + 70); ctx.rotate(-lado * 0.2);
    ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
    ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(46, 0); ctx.lineTo(46, 176); ctx.lineTo(0, 142); ctx.lineTo(-46, 176); ctx.closePath();
    ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.save(); ctx.clip(); ctx.fillStyle = '#00A97A'; ctx.fillRect(-9, 0, 18, 180); ctx.restore();
    ctx.restore();
  });

  // medalha
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 48; ctx.shadowOffsetY = 20;
  g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  g.addColorStop(0, P.c1); g.addColorStop(0.35, P.c2); g.addColorStop(0.7, P.c3); g.addColorStop(1, P.c4);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  g = ctx.createLinearGradient(cx + R, cy + R, cx - R, cy - R);
  g.addColorStop(0, P.c3); g.addColorStop(0.5, P.c2); g.addColorStop(1, P.c1);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R - 14, 0, Math.PI * 2); ctx.fill();
  g = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  g.addColorStop(0, P.c1); g.addColorStop(0.6, P.c2); g.addColorStop(1, P.c3);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R - 28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = P.c4; ctx.globalAlpha = 0.55;
  for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2; ctx.beginPath(); ctx.arc(cx + (R - 21) * Math.cos(a), cy + (R - 21) * Math.sin(a), 3.2, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = P.txt; ctx.font = '800 29px ' + FF;
  honraTextoArco(ctx, 'KAIZEN', cx, cy, R - 66, -Math.PI / 2, 9, false);
  ctx.font = '800 25px ' + FF;
  honraTextoArco(ctx, (HONRA_NIVEL[o.nivel] || '').toUpperCase(), cx, cy, R - 56, Math.PI / 2, 8, true);
  // estrela
  const pts = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 31 : 74; pts.push([cx + rr * Math.cos(a), cy + 4 + rr * Math.sin(a)]); }
  ctx.beginPath(); pts.forEach(function (p, k) { if (k) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
  g = ctx.createLinearGradient(cx - 70, cy - 70, cx + 70, cy + 80); g.addColorStop(0, P.c3); g.addColorStop(1, P.c4);
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = P.c1; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  // brilho
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  g = ctx.createLinearGradient(cx - R, cy - R, cx + R * 0.25, cy + R * 0.25);
  g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); ctx.restore();

  // selo do nível
  const sel = 'SELO DIGITAL KAIZEN  ·  ' + (HONRA_NIVEL[o.nivel] || '').toUpperCase();
  ctx.font = '800 27px ' + FF; const sw = honraLarguraEspacada(ctx, sel, 5) + 84;
  honraCaminho(ctx, cx - sw / 2, 836, sw, 62, 31); ctx.fillStyle = 'rgba(0,0,0,0.24)'; ctx.fill();
  g = ctx.createLinearGradient(cx - sw / 2, 0, cx + sw / 2, 0); g.addColorStop(0, P.c1); g.addColorStop(0.5, P.c2); g.addColorStop(1, P.c3);
  ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = P.c1; honraTextoEspacado(ctx, sel, cx, 876, 5);

  // nome e texto
  ctx.fillStyle = '#FFFFFF'; honraAjustarFonte(ctx, o.nome, 800, 88, 44, 900, FF);
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 3; ctx.fillText(o.nome, cx, 985); ctx.restore();
  g = ctx.createLinearGradient(cx - 70, 0, cx + 70, 0); g.addColorStop(0, P.c1); g.addColorStop(1, P.c3);
  ctx.fillStyle = g; ctx.fillRect(cx - 70, 1007, 140, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '500 32px ' + FF;
  ctx.fillText('concluiu as ' + o.tot + ' cartilhas e todos os quizzes', cx, 1062);
  if (o.turma) { ctx.fillStyle = P.c1; honraAjustarFonte(ctx, o.turma.toUpperCase(), 700, 28, 18, 880, FF); ctx.fillText(o.turma.toUpperCase(), cx, 1110); }

  // números
  const col = [[cx - 300, o.tot + '/' + o.tot, 'CARTILHAS'], [cx, o.pct + '%', 'DE ACERTOS'], [cx + 300, o.data, 'CONCLUSÃO']];
  col.forEach(function (c) {
    ctx.fillStyle = '#FFFFFF'; ctx.font = '800 50px ' + FF; if (ctx.measureText(c[1]).width > 250) ctx.font = '800 40px ' + FF;
    ctx.fillText(c[1], c[0], 1192);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '700 20px ' + FF; honraTextoEspacado(ctx, c[2], c[0], 1228, 4);
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 2;
  [cx - 150, cx + 150].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, 1150); ctx.lineTo(x, 1234); ctx.stroke(); });

  // rodapé
  ctx.fillStyle = 'rgba(255,255,255,0.62)'; honraAjustarFonte(ctx, 'Selo digital do Braun OnLine · não substitui o registro oficial de treinamento', 500, 21, 15, 880, FF);
  ctx.fillText('Selo digital do Braun OnLine · não substitui o registro oficial de treinamento', cx, 1274);
}

/* ---- compartilhar / salvar ---- */
function baixarHonra(blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'cartao-de-honra-braun.png';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function honraComoBlob(cb) {
  const cv = document.getElementById('honraCanvas'); if (!cv) return;
  try { cv.toBlob(function (b) { if (b) cb(b); else toast('Não foi possível gerar a imagem.', 'erro'); }, 'image/png'); }
  catch (e) { toast('Não foi possível gerar a imagem.', 'erro'); }
}
function salvarHonra() { honraComoBlob(function (b) { baixarHonra(b); toast('Imagem salva. Agora é só enviar no grupo.', 'sucesso'); }); }
function compartilharHonra() {
  honraComoBlob(function (blob) {
    const nivel = HONRA_NIVEL[honraStatus().nivel] || '';
    let dados = null;
    try {
      const file = new File([blob], 'cartao-de-honra-braun.png', { type: 'image/png' });
      dados = { files: [file], title: 'Cartão de Honra – Braun OnLine', text: 'Concluí as cartilhas do Braun OnLine e conquistei o selo digital Kaizen ' + nivel + '! 🏅' };
    } catch (e) { dados = null; }
    if (dados && navigator.share && navigator.canShare && navigator.canShare(dados)) {
      navigator.share(dados).catch(function (e) { if (e && e.name !== 'AbortError') { baixarHonra(blob); toast('Imagem salva. Agora é só enviar no grupo.', 'sucesso'); } });
    } else { baixarHonra(blob); toast('Imagem salva. Agora é só enviar no grupo.', 'sucesso'); }
  });
}
function soltarConfeteHonra() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cores = ['#F0C040', '#00A97A', '#FFFFFF', '#7030A0', '#E3262B', '#FFE08A'];
  const c = document.createElement('div'); c.className = 'honra-confete'; c.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < 44; k++) {
    const i = document.createElement('i');
    i.style.left = (Math.random() * 100) + '%'; i.style.background = cores[k % cores.length];
    i.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px'); i.style.setProperty('--rot', (360 + Math.random() * 720) + 'deg');
    i.style.animationDuration = (2.6 + Math.random() * 2.2) + 's'; i.style.animationDelay = (Math.random() * 0.9) + 's';
    c.appendChild(i);
  }
  document.body.appendChild(c); setTimeout(function () { c.remove(); }, 6400);
}

/* ============================================================
   22) NOTIFICAÇÕES PUSH (OneSignal)
   O SDK só é baixado quando o colaborador toca em "Ativar" (ou já tinha ativado antes). Quem não ativa
   nunca conecta a nenhum serviço externo. Ao ativar, enviamos só tags de turma/grupo/região (sem nome nem matrícula).
   Para ligar o recurso em um endereço: preencha o App ID dele em PUSH_APPS (OneSignal > Settings > Keys & IDs).
   Cada endereço precisa do próprio app no OneSignal (o Site URL do app tem que ser igual ao endereço do site).
   Endereço sem App ID (ou fora da lista): o recurso fica totalmente oculto.
   ============================================================ */
const PUSH_APPS = {
  'lbb2026-2027.vercel.app': 'a78d5048-bafb-4995-93a2-4018690eee9b',   // oficial
  'braunonlineteste.vercel.app': '853d0721-b6b5-455c-86c7-062c18cb3615'   // teste
};
function pushAppId() { return PUSH_APPS[location.hostname] || ''; }
const PUSH_SDK_URL = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
let pushSdkPromise = null, pushScriptInjetado = false, pushUltimoErro = '';
const PUSH_LIMITE_MS = 20000;
let pushOS = null;   // objeto do OneSignal depois que o SDK inicia
let pushViolacoes = [], pushOuvindoViolacoes = false;
function pushOuvirViolacoes() {
  if (pushOuvindoViolacoes) return; pushOuvindoViolacoes = true;
  document.addEventListener('securitypolicyviolation', function (e) {
    if (pushViolacoes.length < 6) pushViolacoes.push((e.violatedDirective || '?') + ' bloqueou ' + (e.blockedURI || '?'));
  });
}
function pushDiagnostico() {
  const regs = (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) ? navigator.serviceWorker.getRegistrations() : Promise.resolve([]);
  const rede = new Promise(function (resolve) {
    const t = setTimeout(function () { resolve('sem resposta'); }, 6000);
    try { fetch('https://api.onesignal.com/', { mode: 'no-cors', cache: 'no-store' }).then(function () { clearTimeout(t); resolve('ok'); }, function () { clearTimeout(t); resolve('bloqueada'); }); }
    catch (x) { clearTimeout(t); resolve('bloqueada'); }
  });
  return Promise.all([regs.catch(function () { return []; }), rede]).then(function (r) {
    const ws = r[0].map(function (g) { return g.scope.replace(location.origin, '') + ' (' + (g.active ? 'ativo' : g.waiting ? 'aguardando' : g.installing ? 'instalando' : '?') + ')'; });
    let t = 'rede até o OneSignal: ' + r[1] + '; workers: ' + (ws.join(', ') || 'nenhum');
    if (pushViolacoes.length) t += '; bloqueios de segurança: ' + pushViolacoes.join(' | ');
    return t;
  }).catch(function () { return ''; });
}

function pushDisponivel() { return !!pushAppId(); }
function pushSuportado() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
function pushEhIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function pushInstalado() { return window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); }
function pushAtivoLocal() { return getStorageValue('braun_push_ativo') === '1' && 'Notification' in window && Notification.permission === 'granted'; }

function pushTagsDoPerfil() {
  const t = (getStorageValue('braun_turma_perfil') || '').trim();
  if (!t) return null;
  let regiao, grupo;
  if (['A', 'B', 'C', 'D'].indexOf(t) > -1) { regiao = 'BR'; grupo = (t === 'A' || t === 'C') ? 'AC' : 'BD'; }
  else if (t === '5x2') { regiao = '5x2'; grupo = '5x2'; }
  else if (t.indexOf('1x1') === 0) { regiao = '1x1'; grupo = t; }
  else { regiao = 'MNT'; grupo = (t === 'E' || t === 'G') ? 'EG' : 'FH'; }
  return { turma: t, grupo: grupo, regiao: regiao };
}
function pushDescreverErro(e) {
  const m = (e && (e.message || String(e))) || '';
  if (m === 'sdk') return 'o serviço OneSignal não carregou (sem internet, rede bloqueando o serviço ou bloqueio de segurança)';
  return (m || 'erro desconhecido').slice(0, 180);
}
// O init do OneSignal roda no máximo UMA vez por carregamento da página (rodar duas vezes dá "SDK already initialized").
// Se o init falhar de verdade, tocar de novo mostra o MESMO erro original, que é o que precisamos para diagnosticar.
function pushCarregarSDK() {
  pushOuvirViolacoes();
  if (!pushSdkPromise) {
    pushSdkPromise = new Promise(function (resolve, reject) {
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(function (OneSignal) {
        Promise.resolve(OneSignal.init({
          appId: pushAppId(),
          serviceWorkerPath: location.pathname.replace(/^\//, '').replace(/[^/]*$/, '') + 'push/onesignal/OneSignalSDKWorker.js',
          serviceWorkerParam: { scope: location.pathname.replace(/[^/]*$/, '') + 'push/onesignal/' },
          notifyButton: { enable: false }
        })).then(function () { pushOS = OneSignal; resolve(OneSignal); }, function (e) {
          if (/already initialized/i.test((e && e.message) || '')) { pushOS = OneSignal; resolve(OneSignal); } else reject(e);
        });
      });
      if (!pushScriptInjetado) {
        pushScriptInjetado = true;
        const s = document.createElement('script');
        s.src = PUSH_SDK_URL; s.defer = true;
        s.onerror = function () { pushScriptInjetado = false; pushSdkPromise = null; reject(new Error('sdk')); };
        document.head.appendChild(s);
      }
    });
    pushSdkPromise.catch(function () {});
  }
  const p = pushSdkPromise;
  return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('tempo esgotado ao conectar ao OneSignal (' + (PUSH_LIMITE_MS / 1000) + ' s)')); }, PUSH_LIMITE_MS); })]);
}
function pushSincronizarTags() {
  if (!pushDisponivel() || !pushAtivoLocal()) return;
  pushCarregarSDK().then(function (OneSignal) {
    const tags = pushTagsDoPerfil();
    if (tags) OneSignal.User.addTags(tags);
  }).catch(function () {});
}
// Só considera "ativo" quando o OneSignal devolve o ID da inscrição (evita dizer que ativou sem ter registrado de verdade).
function pushEsperarInscricao(OneSignal) {
  return new Promise(function (resolve, reject) {
    let n = 0;
    (function checar() {
      let id = ''; try { id = OneSignal.User.PushSubscription.id || ''; } catch (e) {}
      if (id) return resolve(id);
      if (++n > 16) return reject(new Error('inscrição não confirmada pelo OneSignal (confira o caminho do worker no painel do OneSignal)'));
      setTimeout(checar, 500);
    })();
  });
}
function pushAtivar() {
  if (!pushDisponivel()) return;
  const btn = document.getElementById('pushBotao'); if (btn) btn.disabled = true;
  pushCarregarSDK().then(function (OneSignal) {
    return Promise.resolve(OneSignal.Notifications.requestPermission()).then(function () {
      const ok = OneSignal.Notifications.permission === true || ('Notification' in window && Notification.permission === 'granted');
      if (!ok) { toast('Notificações não permitidas.', 'erro'); return; }
      return Promise.resolve(OneSignal.User.PushSubscription.optIn()).then(function () { return pushEsperarInscricao(OneSignal); }).then(function () {
        const tags = pushTagsDoPerfil(); if (tags) OneSignal.User.addTags(tags);
        setStorageValue('braun_push_ativo', '1');
        toast('Avisos ativados neste aparelho.', 'sucesso');
      });
    });
  }).then(function () { pushUltimoErro = ''; }, function (e) {
    pushUltimoErro = pushDescreverErro(e);
    try { console.warn('push:', e); } catch (x) {}
    toast('Não foi possível ativar agora. Veja o motivo na tela.', 'erro');
    return pushDiagnostico().then(function (d) { if (d) pushUltimoErro += ' [' + d + ']'; });
  }).then(function () { renderPush(); setTimeout(renderPush, 2500); });
}
function pushDesativar() {
  setStorageValue('braun_push_ativo', '0');
  pushCarregarSDK().then(function (OneSignal) { return OneSignal.User.PushSubscription.optOut(); })
    .catch(function () {}).then(function () { toast('Avisos desativados neste aparelho.', 'sucesso'); renderPush(); });
}
function openPush() {
  closeHamburger(); renderPush(); focusModal('pushCard');
  if (pushAtivoLocal() && !pushOS) pushCarregarSDK().then(function () { setTimeout(renderPush, 1500); }).catch(function () {});
  else if (pushAtivoLocal()) setTimeout(renderPush, 1500);
}
function renderPush() {
  const box = document.getElementById('pushConteudo'); if (!box) return;
  const tags = pushTagsDoPerfil();
  if (!pushSuportado()) {
    box.innerHTML = '<p class="pg-lead">Este navegador não suporta notificações.</p>'; return;
  }
  if (pushEhIOS() && !pushInstalado()) {
    box.innerHTML = '<p class="pg-lead">No iPhone, os avisos só funcionam com o app instalado.</p>' +
      '<div class="pg-card"><span class="pg-ico roxo"><span class="material-symbols-outlined" aria-hidden="true">ios_share</span></span><div><p>Toque em <b>Compartilhar</b>, depois em <b>Adicionar à Tela de Início</b>, e abra o app por lá. Depois volte aqui para ativar. Requer iOS 16.4 ou mais novo.</p></div></div>';
    return;
  }
  if ('Notification' in window && Notification.permission === 'denied') {
    box.innerHTML = '<p class="pg-lead">As notificações estão bloqueadas para este app.</p>' +
      '<div class="pg-card"><span class="pg-ico roxo"><span class="material-symbols-outlined" aria-hidden="true">notifications_off</span></span><div><p>Para ativar, abra as configurações do navegador (ou do app instalado), entre em <b>Notificações</b> e permita. Depois volte aqui.</p></div></div>';
    return;
  }
  const ativo = pushAtivoLocal();
  const aviso = tags ? '' : '<div class="pg-card" style="align-items:center;"><span class="pg-ico roxo"><span class="material-symbols-outlined" aria-hidden="true">badge</span></span><div><p>Preencha sua <b>turma</b> no Meu Perfil para receber os avisos certos.</p><button type="button" class="ct-btn secundario" style="margin-top:8px;padding:10px 14px;" data-action="open-perfil">Abrir Meu Perfil</button></div></div>';
  if (ativo) {
    box.innerHTML = '<p class="pg-lead">Avisos <b>ativos</b> neste aparelho.' + (tags ? ' Você recebe os avisos da turma <b>' + escapeHtml(tags.turma) + '</b> (grupo ' + escapeHtml(tags.grupo) + ').' : '') + '</p>' + aviso +
      '<button type="button" id="pushBotao" class="ct-btn secundario" data-action="push-desativar">' + icoCt('notifications_off') + 'Desativar avisos</button>' +
      '<p class="honra-nota">Os avisos chegam mesmo com o app fechado.</p>' + pushLinhaRegistro();
  } else {
    box.innerHTML = '<p class="pg-lead">Receba avisos importantes da sua turma e da sua área direto no celular, mesmo com o app fechado.</p>' + aviso +
      '<button type="button" id="pushBotao" class="ct-btn primario" data-action="push-ativar">' + icoCt('notifications_active') + 'Ativar avisos</button>' +
      '<p class="honra-nota"><b>Privacidade:</b> ao ativar, este aparelho é registrado no serviço OneSignal, que entrega as notificações. Enviamos só sua turma, grupo de escala e região (sem nome nem matrícula). Você pode desativar quando quiser.</p>' +
      (pushUltimoErro ? '<p class="honra-nota" style="text-align:left;"><b>Detalhe técnico:</b> ' + escapeHtml(pushUltimoErro) + '. Se estiver no Wi-Fi da empresa, tente com os dados móveis.</p>' : '');
  }
}
function pushInfoInscricao() {
  if (!pushOS) return null;
  try { const ps = pushOS.User.PushSubscription; return { id: ps.id || '' }; } catch (e) { return null; }
}
function pushRegistrarDeNovo() {
  pushCarregarSDK().then(function (OneSignal) { return OneSignal.User.PushSubscription.optIn(); })
    .catch(function (e) { pushUltimoErro = pushDescreverErro(e); })
    .then(function () { setTimeout(renderPush, 1800); renderPush(); });
}
// Só no site de teste: mostra uma notificação local, sem passar pelo OneSignal. Separa "o Android mostra?" de "o OneSignal entrega?".
function pushTesteLocal() {
  if (!('Notification' in window) || Notification.permission !== 'granted') { toast('A permissão de notificação não está concedida.', 'erro'); return; }
  if (!navigator.serviceWorker) { toast('Este navegador não tem service worker.', 'erro'); return; }
  Promise.race([navigator.serviceWorker.ready, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('sem service worker ativo')); }, 4000); })]).then(function (reg) {
    return reg.showNotification('Braun OnLine', { body: 'Teste local: se você está vendo isto, o Android mostra as notificações.', tag: 'teste-local' });
  }).then(function () { toast('Teste enviado. Olhe a barra de notificações.', 'sucesso'); })
    .catch(function (e) { toast('Falhou: ' + pushDescreverErro(e), 'erro'); });
}
function pushLinhaRegistro() {
  const info = pushInfoInscricao();
  if (!info) return '<p class="honra-nota">Registro no serviço: verificando…</p>';
  if (info.id) {
    const teste = location.hostname === 'braunonlineteste.vercel.app';
    return '<p class="honra-nota">Registro no serviço: <b>confirmado</b>' + (teste ? '<br>ID: <span style="user-select:all;word-break:break-all;">' + escapeHtml(info.id) + '</span>' : '') + '</p>' +
      (teste ? '<button type="button" class="ct-btn secundario" style="padding:10px 14px;" data-action="push-teste-local">Testar notificação neste aparelho</button>' : '');
  }
  return '<p class="honra-nota">Registro no serviço: <b>pendente</b>. Se não mudar em alguns segundos, toque abaixo.</p>' +
    '<button type="button" class="ct-btn secundario" style="padding:10px 14px;" data-action="push-registrar">Registrar de novo</button>';
}
/* Oferta contextual (pré-aviso): em vez de pedir a permissão na instalação, mostra um cartão dentro do app.
   O prompt nativo do navegador só abre quando a pessoa toca em "Ativar".
   Só aparece se: a turma já estava preenchida ao abrir o app, a permissão ainda não foi decidida, o push ainda não está ativo,
   (no iPhone) o app está instalado, e não há welcome/aba/menu aberto. No máximo 3 vezes, com 7 dias entre elas. */
const PUSH_OFERTA_MAX = 3, PUSH_OFERTA_INTERVALO_MS = 7 * 86400000;
function pushOfertaEstado() { return getJSON('braun_push_oferta', {}); }
function pushOfertaRegistrar() {
  const st = pushOfertaEstado();
  setStorageValue('braun_push_oferta', JSON.stringify({ n: (st.n || 0) + 1, t: Date.now() }));
}
function pushOfertaPodeMostrar() {
  if (!pushDisponivel() || !pushSuportado() || pushAtivoLocal()) return false;
  if (Notification.permission !== 'default') return false;
  if (!pushTagsDoPerfil()) return false;
  if (pushEhIOS() && !pushInstalado()) return false;
  const st = pushOfertaEstado();
  if ((st.n || 0) >= PUSH_OFERTA_MAX) return false;
  if (st.t && Date.now() - st.t < PUSH_OFERTA_INTERVALO_MS) return false;
  return true;
}
function pushOfertaOcupado() {
  const dr = document.getElementById('hamburgerDrawer');
  return document.documentElement.classList.contains('welcome-on') || !!activeModalElement ||
    !!(dr && dr.classList.contains('open')) || !!document.getElementById('push-oferta');
}
function pushOfertaMostrar() {
  const container = document.getElementById('toast-container'); if (!container) return;
  const el = document.createElement('div');
  el.id = 'push-oferta'; el.className = 'toast info';
  el.innerHTML = '<span class="material-symbols-outlined">notifications_active</span>' +
    '<div style="flex:1;"><div class="toast-msg"><b>Receber avisos da sua turma?</b><br>' +
    '<span style="font-weight:500;font-size:0.9em;">Os avisos chegam no celular, mesmo com o app fechado. Usamos só turma e região (sem nome nem matrícula) e você desativa quando quiser.</span></div>' +
    '<div class="toast-actions"><button type="button" class="po-sim">Ativar</button><button type="button" class="secundario po-nao">Agora não</button></div></div>';
  function fechar() { el.classList.add('saindo'); setTimeout(function () { el.remove(); }, 320); }
  el.querySelector('.po-sim').addEventListener('click', function () { fechar(); pushAtivar(); });
  el.querySelector('.po-nao').addEventListener('click', fechar);
  container.appendChild(el);
  pushOfertaRegistrar();   // conta como exibida: ativar, dispensar ou ignorar seguem o mesmo intervalo
  setTimeout(function () { if (el.parentNode) fechar(); }, 30000);
}
function pushOfertaAgendar(tentativa) {
  setTimeout(function () {
    if (!pushOfertaPodeMostrar()) return;
    if (pushOfertaOcupado()) { if (tentativa < 4) pushOfertaAgendar(tentativa + 1); return; }
    pushOfertaMostrar();
  }, tentativa === 0 ? 6000 : 10000);
}
function pushIniciar() {
  if (!pushDisponivel() || !pushSuportado()) return;
  const wrap = document.getElementById('drawerPush'); if (wrap) wrap.style.display = '';
  if (pushAtivoLocal()) setTimeout(pushSincronizarTags, 4000);
  else if (pushTagsDoPerfil()) pushOfertaAgendar(0);   // turma já preenchida ao abrir = não é a primeira sessão
}

/* ============================================================
   21) NOVIDADES
   ============================================================ */
const novidadesData = [
  { id:'nov33', titulo:'🧩 Nova tela de turma', descricao:'No Meu Perfil, a escolha de turma agora é por cartões organizados por área (ECOFLAC, Manutenção, 1x1 e MEDICAL), com turno e seleção em destaque. O ícone da MEDICAL também mudou.', data:'2026-11-22', cartilhaId:null },
  { id:'nov30', titulo:'⏱️ Horas e extras na MEDICAL', descricao:'Novo no menu: Horas e extras. Informe suas horas por dia e o app calcula as horas da semana contra o limite (44h, 42h a partir de 16/12/2026 e 40h a partir de 16/12/2027, conforme a EC 141/2026). Semanas com hora extra aparecem no calendário.', data:'2026-11-21', cartilhaId:null },
  { id:'nov29', titulo:'🎉 Feriado trabalhado na MEDICAL', descricao:'Na escala MEDICAL, toque no feriado e marque “Feriado trabalhado”. Cada feriado trabalhado substitui um dos 2 sábados do mês, e o app ajusta a contagem de sábados automaticamente.', data:'2026-11-19', cartilhaId:null },
  { id:'nov28', titulo:'🎄 Natal mais enfeitado', descricao:'A tela de boas-vindas ganhou bolas de Natal penduradas, pinheiros com neve e um pisca-pisca animado. No dia 25, o calendário mostra uma guirlanda de Natal.', data:'2026-11-19', cartilhaId:null },
  { id:'nov27', titulo:'🌸 MEDICAL em rosa e novo feriado', descricao:'A escala MEDICAL agora usa rosa nos dias de trabalho e verde nas folgas. Também entrou o feriado de Consciência Negra (20/11). No Natal, ramos de parreira enfeitam o topo da tela de boas-vindas.', data:'2026-11-19', cartilhaId:null },
  { id:'nov26', titulo:'🎄 Tema de Natal', descricao:'Em dezembro o app ganha folhas de parreira, neve e clima natalino, mantendo o visual B. Braun. Para ver antes, abra o app com ?natal=1 no endereço; para desligar, use ?natal=0.', data:'2026-11-18', cartilhaId:null },
  { id:'nov25', titulo:'🏥 Nova escala MEDICAL', descricao:'Agora o app tem a escala MEDICAL: segunda a sexta, mais os sábados que você trabalha no mês. Escolha "Escala MEDICAL" no Meu Perfil, toque no sábado desejado no calendário e marque como trabalhado.', data:'2026-11-18', cartilhaId:null },
  { id:'nov24', titulo:'🎨 Novo visual em todo o app', descricao:'As telas do menu ganharam um novo padrão, com títulos, cartões e ícones iguais em todo o app, e o botão Voltar fica no topo de cada tela. As Cartilhas agora têm biblioteca por temas e quiz por etapas, com 101 perguntas, e os Ramais Úteis ganharam busca.', data:'2026-11-07', cartilhaId:null },
  { id:'nov23', titulo:'🗳️ Votação do Colaborador do Mês melhorada', descricao:'Agora o formulário de votação é preenchido automaticamente com seus dados. Digite apenas o nome do colega que você quer votar.', data:'2026-10-02', cartilhaId:null },
  { id:'nov22', titulo:'🏖️ Sugestão inteligente de férias!', descricao:'Agora o app te ajuda a escolher a MELHOR data para suas férias. Você escolhe o mês e a quantidade de dias, e ele mostra as datas que rendem mais dias em casa respeitando sua escala. Acesse: Configurações → Programar Férias.', data:'2026-10-01', cartilhaId:'comousar' },
  { id:'nov20', titulo:'🌞 Saudação Minimalista funcionando', descricao:'Agora o toggle "Saudação Minimalista" realmente funciona. Mostra apenas "Bom dia / Boa tarde / Boa noite".', data:'2026-10-01', cartilhaId:null },
  { id:'nov19', titulo:'📦 Meus Pedidos reformulado!', descricao:'Agora você preenche a quantidade e o tamanho de cada item. O pedido vai direto por e-mail.', data:'2026-09-30', cartilhaId:null },
  { id:'nov18', titulo:'📘 Nova Cartilha: Como usar o Braun OnLine', descricao:'Guia rápido com tudo o que você precisa saber.', data:'2026-09-28', cartilhaId:'comousar' },
  { id:'nov17', titulo:'🔒 Backup e Restauração', descricao:'Exporte e importe todos os seus dados em JSON.', data:'2026-09-27', cartilhaId:null },
  { id:'nov5', titulo:'🧯 Nova Cartilha: Prevenção de Incêndios', descricao:'Aprenda sobre classes de incêndio e método PASS.', data:'2026-07-05', cartilhaId:'incendio' },
  { id:'nov1', titulo:'📘 Nova Cartilha: Compliance', descricao:'Ética, Código de Conduta, LGPD e Canal de Denúncia.', data:'2026-07-04', cartilhaId:'compliance' }
];
const NOV_ICO = { nov24:'palette', nov23:'how_to_vote', nov22:'beach_access', nov20:'wb_sunny', nov19:'inventory_2', nov18:'menu_book', nov17:'cloud_sync', nov5:'local_fire_department', nov1:'menu_book' };
let novidadesLidas = getJSON('braun_novidades_lidas', []);

function openNovidades() { closeAllModals(); renderNovidades(); focusModal('novidadesCard'); }
function renderNovidades() {
  const c = document.getElementById('novidadesLista'); c.innerHTML = '';
  const sorted = novidadesData.slice().sort(function (a, b) { return new Date(b.data) - new Date(a.data); });
  sorted.forEach(function (nov) {
    const lida = novidadesLidas.indexOf(nov.id) > -1;
    const card = document.createElement('div');
    card.className = 'novidade-card' + (lida ? ' lida' : '');
    const b = !lida ? '<span class="badge-novo">NOVO</span>' : '';
    let lh = '';
    if (nov.cartilhaId) lh = '<span class="link-cartilha" data-cart="' + nov.cartilhaId + '">Abrir cartilha <span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">arrow_forward</span></span>';
    const ico = NOV_ICO[nov.id] || (nov.cartilhaId ? 'menu_book' : 'notifications');
    const titulo = String(nov.titulo).replace(/^[^\p{L}\p{N}]+/u, '');
    card.innerHTML = '<span class="pg-ico"><span class="material-symbols-outlined" aria-hidden="true">' + ico + '</span></span><div class="nov-body"><div class="novidade-titulo">' + titulo + ' ' + b + '</div><div class="novidade-desc">' + nov.descricao + '</div>' + lh + '<span class="novidade-data">' + formatarData(nov.data) + '</span></div>';
    card.addEventListener('click', function (e) {
      const l = e.target.closest('.link-cartilha');
      if (l) { e.stopPropagation(); abrirCartilhaPorId(l.dataset.cart); return; }
      marcarNovidadeLida(nov.id);
      if (nov.cartilhaId) abrirCartilhaPorId(nov.cartilhaId);
      else { renderNovidades(); atualizarNovidadesUI(); }
    });
    c.appendChild(card);
  });
  atualizarNovidadesUI();
}
function marcarNovidadeLida(id) {
  if (novidadesLidas.indexOf(id) === -1) { novidadesLidas.push(id); setStorageValue('braun_novidades_lidas', JSON.stringify(novidadesLidas)); }
  renderNovidades(); atualizarNovidadesUI();
}
function marcarTodasNovidadesLidas() {
  novidadesData.forEach(function (n) { if (novidadesLidas.indexOf(n.id) === -1) novidadesLidas.push(n.id); });
  setStorageValue('braun_novidades_lidas', JSON.stringify(novidadesLidas));
  renderNovidades(); atualizarNovidadesUI();
  toast('Todas as novidades marcadas como lidas.', 'info');
}
function atualizarNovidadesUI() {
  const nl = novidadesData.length - novidadesLidas.length;
  const b = document.getElementById('novidadesBadge');
  const btn = document.getElementById('btn-flutuante-novidades');
  const s = document.getElementById('sinoIcon');
  if (nl > 0) { b.style.display = 'inline'; b.innerText = nl; btn.style.display = 'flex'; s.classList.add('animar-sino'); }
  else { b.style.display = 'none'; btn.style.display = 'none'; s.classList.remove('animar-sino'); }
}
function formatarData(ds) { return new Date(ds + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }); }
function abrirCartilhaPorId(id) { closeAllModals(); cartilhaAtiva = id; ctQuiz = null; openCartilhas(); }

/* ============================================================
   22) PESQUISA + VOZ
   ============================================================ */
let resultadoPesquisaAtual = null;
let recognitionInstance = null;
function openPesquisa() {
  closeAllModals(); focusModal('pesquisaCard');
  const h = new Date();
  document.getElementById('pesquisaData').value = h.toISOString().split('T')[0];
  document.getElementById('pesquisaDataTexto').value = '';
  document.getElementById('resultadoTexto').innerHTML = 'Nenhuma pesquisa realizada.';
  document.getElementById('resultadoTexto').style.color = '';
  document.getElementById('resultadoDetalhe').innerText = '';
  resultadoPesquisaAtual = null; atualizarBotaoOuvir();
}
function fecharPesquisa() { closeAllModals(); pararVoz(); }
function atualizarBotaoOuvir() {
  const b = document.getElementById('btnOuvirResultado'), i = document.getElementById('btnOuvirIcon'), t = document.getElementById('btnOuvirTexto');
  if (!b) return;
  const f = window.speechSynthesis && window.speechSynthesis.speaking;
  if (f) { b.classList.add('parar'); i.textContent = 'stop_circle'; t.textContent = 'Parar'; }
  else { b.classList.remove('parar'); i.textContent = 'volume_up'; t.textContent = 'Ouvir resposta'; }
}
function toggleLerResultado() { if (window.speechSynthesis && window.speechSynthesis.speaking) pararVoz(); else lerResultado(); }
function pararVoz() { if (window.speechSynthesis) window.speechSynthesis.cancel(); atualizarBotaoOuvir(); }
function parseDataTexto(texto) {
  const meses = { janeiro:0, fevereiro:1, marco:2, 'março':2, abril:3, maio:4, junho:5, julho:6, agosto:7, setembro:8, outubro:9, novembro:10, dezembro:11, jan:0, fev:1, mar:2, abr:3, mai:4, jun:5, jul:6, ago:7, set:8, out:9, nov:10, dez:11 };
  texto = texto.toLowerCase().trim();
  let m = texto.match(/^(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})$/);
  if (m) { let d = parseInt(m[1]), me = parseInt(m[2]) - 1, a = parseInt(m[3]); if (a<100) a+=2000; const dt = new Date(a, me, d); if (!isNaN(dt.getTime())) return dt; }
  m = texto.match(/^(\d{1,2})\s*(?:de\s*)?([a-zçãáé]+)\s*(?:de\s*)?(\d{2,4})$/);
  if (m) { let d = parseInt(m[1]), mn = m[2], a = parseInt(m[3]); if (a<100) a+=2000; if (meses[mn]!==undefined) { const dt = new Date(a, meses[mn], d); if (!isNaN(dt.getTime())) return dt; } }
  m = texto.match(/^([a-zçãáé]+)\s*(?:de\s*)?(\d{2,4})$/);
  if (m) { let mn = m[1], a = parseInt(m[2]); if (a<100) a+=2000; if (meses[mn]!==undefined) { const dt = new Date(a, meses[mn], 1); if (!isNaN(dt.getTime())) return dt; } }
  return null;
}
function pesquisarData() {
  const di = document.getElementById('pesquisaData').value;
  let ti = document.getElementById('pesquisaDataTexto').value.trim();
  let do_ = null;
  if (ti) { do_ = parseDataTexto(ti); if (do_) { document.getElementById('pesquisaData').value = do_.getFullYear() + '-' + String(do_.getMonth()+1).padStart(2,'0') + '-' + String(do_.getDate()).padStart(2,'0'); } }
  else if (di) { const p = di.split('-'); do_ = new Date(parseInt(p[0]), parseInt(p[1])-1, parseInt(p[2])); }
  const rd = document.getElementById('resultadoTexto'), dd = document.getElementById('resultadoDetalhe');
  if (!do_ || isNaN(do_.getTime())) { rd.innerHTML = icoStatus('error', '', 'var(--accent)') + '<div>Data inválida.</div>'; dd.innerText = 'Use dd/mm/aaaa.'; resultadoPesquisaAtual = null; atualizarBotaoOuvir(); return; }
  const r = currentRegion, t = currentTurma;
  const trab = isTrabalhando(do_, r, t), fer = isFerias(do_);
  let st, cor, ih, det;
  const rn = nomeRegiao(r), tf = formatarTurmaParaVoz(t);
  if (r === '1x1' || r === '5x2') det = 'Região: Escala ' + tf; else det = 'Região: ' + rn + ' · Turmas ' + tf;
  const modoP = modoFeriados();
  const fnomeP = getFeriados(do_.getFullYear())[String(do_.getMonth() + 1).padStart(2, '0') + '-' + String(do_.getDate()).padStart(2, '0')] || '';
  if (modoP) {
    if (fer) { st = 'EM FÉRIAS'; cor = 'var(--ferias)'; ih = icoStatus('flight', 'icone-ferias', cor); }
    else if (fnomeP) { st = 'FERIADO'; cor = 'var(--accent)'; ih = icoStatus('celebration', 'icone-folga', cor); }
    else { st = 'SEM FERIADO'; cor = 'var(--primary)'; ih = icoStatus('event', '', cor); }
    det = fnomeP;
  }
  else if (fer) { st = 'EM FÉRIAS'; cor = 'var(--ferias)'; ih = icoStatus('flight', 'icone-ferias', cor); }
  else if (trab) {
    if (r === '1x1') st = isTurnoNoite1x1(t) ? 'TRABALHANDO (NOITE)' : 'TRABALHANDO (MANHÃ)'; else st = 'TRABALHANDO';
    cor = r === '1x1' && isTurnoNoite1x1(t) ? 'var(--roxo-1x1)' : 'var(--accent)';
    ih = icoStatus('settings', 'icone-trabalho', cor);
  } else { st = 'DE FOLGA'; cor = 'var(--primary)'; ih = icoStatus('beach_access', 'icone-folga', cor); }
  rd.style.color = cor;
  rd.innerHTML = ih + '<div><strong>' + diaDaSemanaPorExtenso(do_) + ', ' + do_.toLocaleDateString('pt-BR', { day:'2-digit', month:'long', year:'numeric' }) + '</strong></div><div style="font-size:1.1em;">' + st + '</div>';
  dd.innerText = det;
  resultadoPesquisaAtual = { data: do_, status: st, detalhes: det, ferias: fer, trabalhando: trab, modo: modoP, feriado: fnomeP };
  atualizarBotaoOuvir();
  if (getStorageValue('braun_voice_response') !== 'false') lerResultado();
}
function iniciarReconhecimentoVoz() {
  const ct = document.getElementById('pesquisaDataTexto'); if (!ct) return;
  if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { ct.placeholder = 'Sem suporte.'; toast('Navegador sem suporte a voz.', 'aviso'); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (recognitionInstance) { recognitionInstance.abort(); recognitionInstance = null; }
  const rec = new SR(); rec.lang = 'pt-BR'; rec.continuous = false; rec.interimResults = false;
  rec.onstart = function () { ct.placeholder = 'Ouvindo...'; ct.style.borderColor = 'var(--accent)'; };
  rec.onerror = function (e) { ct.placeholder = 'Toque no microfone...'; ct.style.borderColor = ''; recognitionInstance = null; if (e.error === 'not-allowed') toast('Permissão negada.', 'erro'); };
  rec.onresult = function (e) { ct.value = e.results[0][0].transcript; ct.placeholder = 'Toque no microfone...'; ct.style.borderColor = ''; recognitionInstance = null; pesquisarData(); };
  rec.onend = function () { ct.placeholder = 'Toque no microfone...'; ct.style.borderColor = ''; recognitionInstance = null; };
  try { rec.start(); recognitionInstance = rec; } catch (e) { console.warn(e); }
}
/* ---------- Voz da resposta: feminina / masculina, usando as melhores vozes do aparelho ---------- */
function vozesPt() {
  if (!window.speechSynthesis) return [];
  const todas = window.speechSynthesis.getVoices() || [];
  const pt = todas.filter(function (v) { return /^pt([-_]|$)/i.test(v.lang || ''); });
  const br = pt.filter(function (v) { return /^pt[-_]br/i.test(v.lang || ''); });
  return br.length ? br : pt;
}
function pontuarVoz(v) {
  const n = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
  let p = 0;
  if (/natural|neural|online|premium|enhanced|wavenet|studio/.test(n)) p += 6;
  if (/network|google|microsoft|siri/.test(n)) p += 3;
  if (v.localService === false) p += 2;
  if (/compact|espeak|robot/.test(n)) p -= 5;
  return p;
}
function generoVoz(v) {
  const n = ((v.name || '') + ' ' + (v.voiceURI || '')).toLowerCase();
  if (/female|feminin|francisca|thalita|maria|luciana|fernanda|vit[oó]ria|camila|joana|helena|raquel|\bafs\b|[-_]f\d|smt-f/.test(n)) return 'f';
  if (/\bmale\b|masculin|antonio|ant[oô]nio|felipe|donato|jorge|ricardo|daniel|\bptd\b|[-_]m\d|smt-m/.test(n)) return 'm';
  return '';
}
function obterGeneroVoz() { return getStorageValue('braun_voz_genero') === 'm' ? 'm' : 'f'; }
function escolherVoz(g) {
  const lista = vozesPt().sort(function (a, b) { return pontuarVoz(b) - pontuarVoz(a); });
  // 1) voz que o usuário escolheu para este gênero
  const salva = getStorageValue('braun_voz_nome_' + g);
  if (salva && salva !== 'auto') {
    const v = lista.filter(function (x) { return x.voiceURI === salva; })[0];
    if (v) return { voz: v, tom: 1, rate: 1 };
  }
  // 2) voz que o nome indica ser do gênero pedido
  const doGenero = lista.filter(function (v) { return generoVoz(v) === g; })[0];
  if (doGenero) return { voz: doGenero, tom: 1, rate: 1 };
  // 3) masculina sem pista pelo nome: usa OUTRA voz diferente da feminina, se o aparelho tiver mais de uma
  if (g === 'm') {
    const fem = escolherVoz('f').voz;
    const outra = lista.filter(function (v) { return v !== fem && generoVoz(v) !== 'f'; })[0]
      || lista.filter(function (v) { return v !== fem; })[0];
    if (outra) return { voz: outra, tom: 0.9, rate: 1 };
  }
  // 4) só uma voz: usa a melhor e ajusta o tom (muitas vozes online ignoram o tom)
  const base = lista.filter(function (v) { return generoVoz(v) !== (g === 'f' ? 'm' : 'f'); })[0] || lista[0] || null;
  const gb = base ? generoVoz(base) : '';
  let tom = 1;
  if (gb && gb !== g) tom = g === 'm' ? 0.78 : 1.2;
  else if (!gb) tom = g === 'm' ? 0.78 : 1;
  return { voz: base, tom: tom, rate: tom === 1 ? 1 : 0.97 };
}
function falar(texto) {
  if (!window.speechSynthesis) { toast('Navegador sem suporte a voz.', 'aviso'); return; }
  const esc = escolherVoz(obterGeneroVoz());
  const frases = texto.match(/[^.!?]+[.!?]?/g) || [texto];
  window.speechSynthesis.cancel();
  frases.forEach(function (f, i) {
    const t = f.trim(); if (!t) return;
    const u = new SpeechSynthesisUtterance(t);
    u.lang = (esc.voz && esc.voz.lang) || 'pt-BR';
    if (esc.voz) u.voice = esc.voz;
    u.rate = esc.rate; u.pitch = esc.tom;
    if (i === frases.length - 1) { u.onend = atualizarBotaoOuvir; u.onerror = atualizarBotaoOuvir; }
    window.speechSynthesis.speak(u);
  });
  setTimeout(atualizarBotaoOuvir, 100);
}
function textoNaturalResultado(r) {
  const d = r.data, dia = d.getDate();
  const mes = d.toLocaleDateString('pt-BR', { month: 'long' });
  const cab = diaDaSemanaPorExtenso(d) + ', ' + (dia === 1 ? 'primeiro' : dia) + ' de ' + mes + ' de ' + d.getFullYear() + '.';
  if (r.modo) return cab + ' ' + (r.ferias ? 'Nesse dia, você está de férias.' : r.feriado ? 'Nesse dia é feriado: ' + r.feriado + '.' : 'Nesse dia não há feriado.');
  let sit;
  if (r.ferias) sit = 'Nesse dia, você está de férias.';
  else if (r.trabalhando) sit = /NOITE/.test(r.status) ? 'Nesse dia, você trabalha, no turno da noite.' : /MANH/.test(r.status) ? 'Nesse dia, você trabalha, no turno da manhã.' : 'Nesse dia, você trabalha.';
  else sit = 'Nesse dia, você está de folga.';
  const det = (r.detalhes || '').replace(/\s*·\s*/g, '. ').replace(/1x1/gi, 'um por um').replace(/^Região:\s*/i, 'Região ') + '.';
  return cab + ' ' + sit + ' ' + det;
}
function lerResultado() {
  if (!resultadoPesquisaAtual) { toast('Faça uma pesquisa primeiro.', 'aviso'); return; }
  falar(textoNaturalResultado(resultadoPesquisaAtual));
}
function testarVoz() {
  falar(obterGeneroVoz() === 'm'
    ? 'Olá! Esta é a voz masculina do Braun Online. Sua escala na palma da mão.'
    : 'Olá! Esta é a voz feminina do Braun Online. Sua escala na palma da mão.');
}
function definirGeneroVoz(g) {
  setStorageValue('braun_voz_genero', g);
  atualizarUIVoz(); testarVoz();
}
function rotuloVoz(v, i) {
  const uri = String(v.voiceURI || '');
  let cod = uri && uri !== v.name ? uri.replace(/^.*?-x-/i, '') : '';
  if (cod.length > 28) cod = cod.slice(0, 28) + '…';
  const gen = generoVoz(v) === 'f' ? ' ♀' : generoVoz(v) === 'm' ? ' ♂' : '';
  return (i + 1) + '. ' + v.name + (cod ? ' [' + cod + ']' : '') + (v.localService === false ? ' · online' : '') + gen;
}
function atualizarUIVoz() {
  const g = obterGeneroVoz();
  const f = document.getElementById('vozFem'), m = document.getElementById('vozMasc');
  if (f) f.setAttribute('aria-checked', g === 'f' ? 'true' : 'false');
  if (m) m.setAttribute('aria-checked', g === 'm' ? 'true' : 'false');
  const lista = vozesPt().sort(function (a, b) { return pontuarVoz(b) - pontuarVoz(a); });
  const sel = document.getElementById('vozEspecifica');
  if (sel) {
    const atual = getStorageValue('braun_voz_nome_' + g) || 'auto';
    sel.innerHTML = '';
    const o0 = document.createElement('option'); o0.value = 'auto'; o0.textContent = 'Automática'; sel.appendChild(o0);
    lista.forEach(function (v, i) {
      const o = document.createElement('option'); o.value = v.voiceURI; o.textContent = rotuloVoz(v, i);
      sel.appendChild(o);
    });
    sel.value = atual; if (sel.value !== atual) sel.value = 'auto';
  }
  const info = document.getElementById('vozInfo');
  if (info) {
    const e = escolherVoz(g);
    let t = e.voz ? 'Voz em uso: ' + e.voz.name + (e.tom !== 1 ? ' (tom ajustado)' : '') + '.' : 'Nenhuma voz em português encontrada neste aparelho.';
    if (lista.length <= 1) t += ' Este aparelho tem só 1 voz em português, então a masculina pode soar igual. Instale outra em Configurações > Conversão de texto em voz.';
    else t += ' ♀/♂ é um palpite pelo nome; escolha a voz na lista e ouça.';
    info.textContent = t;
  }
}

/* ============================================================
   23) CONQUISTAS
   ============================================================ */
const conquistas = {
  primeiro_passo: { id:'primeiro_passo', titulo:'Primeiro Passo', descricao:'Marcou a primeira cartilha como lida', icone:'&#127937;' },
  leitor_dedicado: { id:'leitor_dedicado', titulo:'Leitor Dedicado', descricao:'Leu 5 cartilhas', icone:'&#128218;' },
  expert_braun: { id:'expert_braun', titulo:'Expert Braun', descricao:'Completou todas as 10 cartilhas', icone:'&#127942;' },
  quiz_master: { id:'quiz_master', titulo:'Quiz Master', descricao:'Acertou 10 perguntas de quiz', icone:'&#127919;' },
  cartao_honra: { id:'cartao_honra', titulo:'Cartão de Honra', descricao:'Concluiu as 10 cartilhas e todos os quizzes e ganhou o selo digital Kaizen', icone:'&#127941;' }
};
const CONQ_ICO = { primeiro_passo:'flag', leitor_dedicado:'auto_stories', expert_braun:'workspace_premium', quiz_master:'target', cartao_honra:'military_tech' };
function getConquistas() { return getJSON('braun_conquistas', []); }
function salvarConquista(id) {
  const l = getConquistas();
  if (l.indexOf(id) === -1) { l.push(id); setStorageValue('braun_conquistas', JSON.stringify(l)); mostrarConquistaDesbloqueada(id); }
}
function mostrarConquistaDesbloqueada(id) {
  const c = conquistas[id]; if (!c) return;
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;bottom:110px;left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#7030A0,#00A97A);color:white;padding:16px 24px;border-radius:20px;font-weight:800;box-shadow:0 10px 30px rgba(0,0,0,0.3);z-index:3000;display:flex;align-items:center;gap:12px;animation:bounceIn 0.6s cubic-bezier(0.68,-0.55,0.27,1.55);max-width:90%;';
  t.innerHTML = '<span class="pg-ico sm" style="background:rgba(255,255,255,0.22);"><span class="material-symbols-outlined" aria-hidden="true">' + (CONQ_ICO[id] || 'military_tech') + '</span></span><div><div style="font-size:0.75em;opacity:0.85;">CONQUISTA DESBLOQUEADA</div><div style="font-size:1.1em;">' + c.titulo + '</div></div>';
  const nT = document.querySelectorAll('[data-conq-toast]').length; t.setAttribute('data-conq-toast', '1'); if (nT) t.style.bottom = (110 + nT * 84) + 'px';
  document.body.appendChild(t);
  setTimeout(function () { t.style.opacity = '0'; t.style.transition = 'opacity 0.4s'; setTimeout(function () { t.remove(); }, 400); }, 3500);
}
function openConquistas() {
  closeHamburger();
  verificarCartaoHonra(false, true);
  const l = getConquistas(), todas = Object.values(conquistas);
  const n = todas.filter(function (co) { return l.indexOf(co.id) > -1; }).length;
  const pct = Math.round((n / todas.length) * 100);
  document.getElementById('conqResumo').innerHTML =
    '<div class="ct-stats dois"><div class="ct-stat"><b>' + n + '/' + todas.length + '</b><span>Desbloqueadas</span></div><div class="ct-stat"><b>' + pct + '%</b><span>Progresso</span></div></div>' +
    '<div class="ct-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="Progresso de conquistas"><i style="width:' + pct + '%"></i></div>';
  const c = document.getElementById('listaConquistas');
  c.innerHTML = todas.map(function (co) {
    const d = l.indexOf(co.id) > -1;
    return '<div class="pg-card' + (d ? '' : ' bloqueada') + '" style="align-items:center;">' +
      '<span class="pg-ico ' + (d ? 'roxo' : 'cinza') + '"><span class="material-symbols-outlined" aria-hidden="true">' + (CONQ_ICO[co.id] || 'military_tech') + '</span></span>' +
      '<div><h3>' + co.titulo + '</h3><p>' + co.descricao + '</p>' +
      '<span class="conq-status"><span class="material-symbols-outlined" aria-hidden="true">' + (d ? 'check_circle' : 'lock') + '</span>' + (d ? 'Desbloqueada' : 'Bloqueada') + '</span>' +
      (co.id === 'cartao_honra' && d ? '<button type="button" class="ct-btn primario" style="margin-top:10px;padding:10px 14px;" data-action="open-honra"><span class="material-symbols-outlined" aria-hidden="true">military_tech</span>Ver meu Cartão de Honra</button>' : '') + '</div></div>';
  }).join('');
  focusModal('conquistasCard');
}

/* ============================================================
   24) EVENT BINDING
   ============================================================ */
const ACTION_MAP = {
  'go-greeting': goToGreeting,
  'voz-fem': function () { definirGeneroVoz('f'); },
  'voz-masc': function () { definirGeneroVoz('m'); },
  'testar-voz': testarVoz,
  'install-pwa': installPWA,
  'aplicar-atualizacao': aplicarAtualizacao,
  'dispensar-atualizacao': dispensarAtualizacao,
  'open-novidades': openNovidades,
  'open-pesquisa': openPesquisa,
  'toggle-sabado-5x2': toggleSabado5x2,
  'toggle-feriado-5x2': toggleFeriado5x2,
  'open-horas-5x2': openHoras5x2,
  'salvar-horas-5x2': salvarHoras5x2,
  'horas-mes-ant': horasMesAnt5x2,
  'horas-mes-prox': horasMesProx5x2,
  'mes-anterior': function () { mudarMes(-1); },
  'mes-proximo': function () { mudarMes(1); },
  'ir-hoje': irParaHoje,
  'close-drawer': closeHamburger,
  'open-perfil': openMeuPerfil,
  'open-ramais': function () { closeHamburger(); openRamais(); },
  'open-colaborador': openColaboradorDoMes,
  'open-galeria': openGaleriaVencedores,
  'open-pedidos': openMeusPedidos,
  'open-cartilhas': function () { cartilhaAtiva = null; ctQuiz = null; openCartilhas(); },
  'cartilha-lista': voltarBibliotecaCartilhas,
  'open-conquistas': openConquistas,
  'open-honra': function () { openHonra(false); },
  'open-push': openPush,
  'push-ativar': pushAtivar,
  'push-desativar': pushDesativar,
  'push-registrar': pushRegistrarDeNovo,
  'push-teste-local': pushTesteLocal,
  'honra-compartilhar': compartilharHonra,
  'honra-salvar': salvarHonra,
  'open-config': function () { closeHamburger(); openConfig(); },
  'toggle-dark': function () { toggleDarkMode(); closeHamburger(); },
  'open-privacy': function () { closeHamburger(); openPrivacy(); },
  'close-modals': closeAllModals,
  'marcar-novidades': marcarTodasNovidadesLidas,
  'copy-lote': copyLote,
  'save-nota': saveNota,
  'open-ferias': openFerias,
  'sugerir-ferias': sugerirFerias,
  'open-stats': openStats,
  'export-ics': exportarEscalaICS,
  'export-backup': exportarBackup,
  'import-backup': importarBackup,
  'save-ferias': saveFerias,
  'confirm-clear-ferias': confirmarClearFerias,
  'save-perfil-fechar': function () { salvarDadosPerfil(); pushSincronizarTags(); closeAllModals(); },
  'votar': abrirFormularioVotacao,

  'enviar-pedido': enviarPedidoEmail,
  'limpar-pedido': limparPedido,
  'mic': iniciarReconhecimentoVoz,
  'pesquisar': pesquisarData,
  'toggle-voz': toggleLerResultado,
  'fechar-pesquisa': fecharPesquisa
};
function bindAll() {
  document.addEventListener('click', function (e) {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const a = el.getAttribute('data-action');
    const f = ACTION_MAP[a];
    if (typeof f !== 'function') return;
    try { f(); } catch (err) {
      registrarErro('ação ' + a, err);
      toast('Não foi possível concluir essa ação. Tente novamente.', 'erro', 4000);
    }
  });
  document.querySelectorAll('.tab[data-region]').forEach(function (t) { t.addEventListener('click', function () { setRegion(t.dataset.region); }); });
  const tb = document.getElementById('turmaBadge');
  if (tb) {
    tb.addEventListener('click', openMeuPerfil);
    tb.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openMeuPerfil(); } });
  }
  const mb = document.getElementById('menuButton'); if (mb) mb.addEventListener('click', openHamburger);
  const do_ = document.getElementById('drawerOverlay'); if (do_) do_.addEventListener('click', closeHamburger);
  const ov = document.getElementById('overlay'); if (ov) ov.addEventListener('click', closeAllModals);
  const mg = document.getElementById('minimalGreetingToggle'); if (mg) mg.addEventListener('change', toggleMinimalGreeting);
  const vr = document.getElementById('voiceResponseToggle'); if (vr) vr.addEventListener('change', toggleVoiceResponse);
  const ve = document.getElementById('vozEspecifica'); if (ve) ve.addEventListener('change', function () { setStorageValue('braun_voz_nome_' + obterGeneroVoz(), ve.value); atualizarUIVoz(); testarVoz(); });
  if (window.speechSynthesis) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.addEventListener('voiceschanged', atualizarUIVoz); } catch (e) {} }
  const tp = document.getElementById('turmaPerfil'); if (tp) tp.addEventListener('change', salvarDadosPerfil);
  const ap = document.getElementById('anoPerfil'); if (ap) ap.addEventListener('change', salvarDadosPerfil);
  const bf = document.getElementById('backupFileInput'); if (bf) bf.addEventListener('change', handleBackupFile);
  const pdt = document.getElementById('pesquisaDataTexto'); if (pdt) pdt.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pesquisarData(); } });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (activeModalElement) closeAllModals(); else if (document.getElementById('hamburgerDrawer').classList.contains('open')) closeHamburger(); }
  });
  // Atalhos de teclado (versão PC: tela larga + mouse): ← mês anterior, → próximo mês, T = hoje
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key; if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 't' && k !== 'T') return;
    const el = e.target;
    if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
    if (activeModalElement || document.getElementById('hamburgerDrawer').classList.contains('open') || document.documentElement.classList.contains('welcome-on')) return;
    if (!window.matchMedia || !window.matchMedia('(min-width: 1100px) and (hover: hover) and (pointer: fine)').matches) return;
    e.preventDefault();
    if (k === 'ArrowLeft') mudarMes(-1); else if (k === 'ArrowRight') mudarMes(1); else irParaHoje();
  });
  bindCalendarioDelegation();
}

/* ============================================================
   25) INIT
   ============================================================ */
(function init() {
  const st = getStorageValue('braun_turma_perfil');
  if (st) {
    let r, g;
    if (['A','B','C','D'].indexOf(st) > -1) { r = 'BR'; g = (st === 'A' || st === 'C') ? 'AC' : 'BD'; }
    else if (st === '5x2') { r = '5x2'; g = '5x2'; }
    else if (st.indexOf('1x1') === 0) { r = '1x1'; g = st; }
    else { r = 'MNT'; g = (st === 'E' || st === 'G') ? 'EG' : 'FH'; }
    currentRegion = r; currentTurma = g;
    setStorageValue('braun_last_region', r);
    setStorageValue('braun_turma_' + r, g);
  } else {
    const sr = getStorageValue('braun_last_region') || 'BR';
    currentRegion = sr;
    if (sr === '5x2') currentTurma = '5x2';
    else if (sr === '1x1') currentTurma = getStorageValue('braun_turma_1x1') || '1x1A';
    else currentTurma = getStorageValue('braun_turma_' + sr) || (sr === 'BR' ? 'AC' : 'EG');
  }
  document.querySelectorAll('.tab').forEach(function (t) { t.classList.remove('active'); });
  const at = document.getElementById('tab-' + currentRegion);
  if (at) { at.classList.add('active'); at.setAttribute('aria-selected', 'true'); }
})();

safeRun('boasVindas', boasVindas);

// Inicialização não depende mais do evento 'load' (que espera TODOS os recursos: imagens, fontes...).
// Como o app.js é defer, o DOM já está pronto aqui; 'load' fica só como reserva.
var appIniciado = false;
function iniciarApp() {
  if (appIniciado) return;
  appIniciado = true;
  aplicarModoFeriados();
  safeRun('prepararModais', prepararModais);
  setTimeout(function () { document.documentElement.classList.add('fonts-ok'); }, 6000);   // reserva: nunca deixa os ícones escondidos
  safeRun('bindCartilhas', bindCartilhas);
  safeRun('prepararRamais', prepararRamais);
  safeRun('offsetCalendario', function () {
    atualizarOffsetCalendario();
    window.addEventListener('resize', atualizarOffsetCalendario);
    const sb = document.querySelector('.sticky-header-block');
    if (sb && window.ResizeObserver) new ResizeObserver(atualizarOffsetCalendario).observe(sb);
  });
  safeRun('boasVindas', boasVindas);
  safeRun('bindAll', bindAll);
  safeRun('startClock', startClock);
  safeRun('tick', tick);
  safeRun('atualizarLegenda1x1', atualizarLegenda1x1);
  safeRun('gerarCalendario', gerarCalendario);
  safeRun('atualizarBadgeTurma', atualizarBadgeTurma);
  safeRun('preencherDadosModais', preencherDadosModais);
  safeRun('atualizarNovidadesUI', atualizarNovidadesUI);
  safeRun('atualizarTituloMes', atualizarTituloMes);
  safeRun('atualizarBannerAvisos', atualizarBannerAvisos);
  safeRun('pushIniciar', pushIniciar);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarApp);
else iniciarApp();
window.addEventListener('load', iniciarApp);