/* Braun OnLine - camada "app nativo" (2026.12.21b)
   Transições de tela, botão voltar do sistema, gestos, vibração leve, ondas de toque (Android),
   barra de status que acompanha a tela e aviso de conexão. Tudo por cima do app existente:
   se qualquer parte falhar, o app continua funcionando como antes.
   Desligar: abrir o app com ?nativo=0 (religar com ?nativo=1). */
(function (global) {
  'use strict';

  /* ---------- lógica pura (também usada nos testes) ---------- */
  function decidirSwipe(dx, dy, dt) {          // 1 = próximo mês, -1 = mês anterior, 0 = nada
    var ax = Math.abs(dx), ay = Math.abs(dy);
    if (dt > 700 || ax < 64 || ax < ay * 1.8) return 0;
    return dx < 0 ? 1 : -1;
  }
  function rgbParaHex(c) {
    var m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(c || '');
    if (!m) return null;
    return '#' + [m[1], m[2], m[3]].map(function (n) { var h = Number(n).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
  }
  // Botão voltar / gesto de voltar do sistema fecha a tela aberta (em vez de sair do app).
  // Cada vez que uma tela ou o menu abre, entra UMA entrada no histórico; ao fechar por dentro do app, ela é desfeita.
  function criarHistorico(env) {
    var empurrado = false, ignorar = 0, querEmpurrar = false;
    function sync() {
      var aberto = env.aberto();
      if (aberto && !empurrado) {
        if (ignorar > 0) { querEmpurrar = true; return; }
        env.history.pushState({ nv: 1 }, '');
        empurrado = true;
      } else if (!aberto && empurrado) {
        empurrado = false; ignorar++; env.history.back();
      }
    }
    function aoVoltar() {                       // evento popstate
      if (ignorar > 0) {
        ignorar--;
        if (ignorar === 0 && querEmpurrar) { querEmpurrar = false; sync(); }
        return;
      }
      if (empurrado) { empurrado = false; env.fecharTudo(); }
    }
    return { sync: sync, aoVoltar: aoVoltar, estado: function () { return { empurrado: empurrado, ignorar: ignorar, querEmpurrar: querEmpurrar }; } };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { decidirSwipe: decidirSwipe, rgbParaHex: rgbParaHex, criarHistorico: criarHistorico }; }
  if (typeof document === 'undefined') return;

  /* ---------- chave de desligamento ---------- */
  var KEY = 'braun_nativo';
  try {
    if (/[?&]nativo=0/.test(location.search)) localStorage.setItem(KEY, '0');
    if (/[?&]nativo=1/.test(location.search)) localStorage.removeItem(KEY);
    if (localStorage.getItem(KEY) === '0') return;
  } catch (e) {}

  function $(id) { return document.getElementById(id); }
  function mq(q) { try { return !!(global.matchMedia && global.matchMedia(q).matches); } catch (e) { return false; } }

  var root = document.documentElement;
  var ua = navigator.userAgent || '';
  var isIOS = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var standalone = mq('(display-mode: standalone)') || navigator.standalone === true;
  var reduzido = mq('(prefers-reduced-motion: reduce)');

  try {
    root.classList.add('nv', isIOS ? 'nv-ios' : (isAndroid ? 'nv-android' : 'nv-desktop'));
    if (standalone) root.classList.add('nv-standalone');
  } catch (e) { return; }

  /* ---------- vibração leve (Android) ---------- */
  var ultimaVib = 0;
  function vibrar(tipo) {
    var agora = Date.now();
    if (agora - ultimaVib < 45) return;
    ultimaVib = agora;
    try {
      if (!navigator.vibrate || localStorage.getItem('braun_haptico') === '0') return;
      navigator.vibrate(tipo === 'ok' ? [8, 30, 8] : tipo === 'erro' ? [20, 40, 20] : 7);
    } catch (e) {}
  }

  /* ---------- fundo escurecido atrás das telas ---------- */
  var dim = document.createElement('div');
  dim.id = 'nvDim'; dim.setAttribute('aria-hidden', 'true');
  document.body.appendChild(dim);

  /* ---------- cor da barra de status acompanha a tela ---------- */
  var metaTema = document.querySelector('meta[name="theme-color"]');
  var temaBase = metaTema ? metaTema.getAttribute('content') : null;
  function ajustarTema(modal) {
    if (!metaTema) return;
    if (modal && !mq('(min-width: 700px)')) {
      var hex = rgbParaHex(getComputedStyle(modal).backgroundColor);
      if (hex) { metaTema.setAttribute('content', hex); return; }
    }
    if (temaBase) metaTema.setAttribute('content', temaBase);
  }

  /* ---------- telas, menu e botão voltar ---------- */
  function drawerAberto() { var d = $('hamburgerDrawer'); return !!(d && d.classList.contains('open')); }
  function fecharTudo() {
    try { if (document.querySelector('.bottom-modal.show') && typeof closeAllModals === 'function') closeAllModals(); } catch (e) {}
    try { if (drawerAberto() && typeof closeHamburger === 'function') closeHamburger(); } catch (e) {}
  }
  var historico = criarHistorico({
    history: global.history,
    aberto: function () { return !!document.querySelector('.bottom-modal.show') || drawerAberto(); },
    fecharTudo: fecharTudo
  });
  var sincAgendado = false;
  function sincronizar() {
    sincAgendado = false;
    var modal = document.querySelector('.bottom-modal.show');
    root.classList.toggle('nv-modal', !!modal);
    root.classList.toggle('nv-drawer', drawerAberto());
    ajustarTema(modal);
    try { historico.sync(); } catch (e) {}
  }
  function agendar() { if (sincAgendado) return; sincAgendado = true; (global.requestAnimationFrame || setTimeout)(sincronizar); }
  try {
    var mo = new MutationObserver(agendar);
    var alvos = document.querySelectorAll('.bottom-modal, #hamburgerDrawer');
    for (var i = 0; i < alvos.length; i++) mo.observe(alvos[i], { attributes: true, attributeFilter: ['class'] });
  } catch (e) {}
  global.addEventListener('popstate', function () { try { historico.aoVoltar(); } catch (e) {} });

  /* ---------- troca de escala (abas) com transição ---------- */
  var ultimoToqueAba = 0;
  document.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('.tab[data-region]')) ultimoToqueAba = Date.now();
  }, true);
  if (typeof global.setRegion === 'function') {
    var setRegionOriginal = global.setRegion;
    global.setRegion = function (r) {
      var self = this, args = arguments;
      var host = $('calendario-box');
      var porToque = Date.now() - ultimoToqueAba < 800;
      var atual = null; try { atual = currentRegion; } catch (e) {}
      if (!porToque || reduzido || !host || !host.animate || atual === null || r === atual) return setRegionOriginal.apply(self, args);
      try {
        var ordem = [].map.call(document.querySelectorAll('.tab[data-region]'), function (t) { return t.dataset.region; });
        var dir = ordem.indexOf(r) >= ordem.indexOf(atual) ? 1 : -1;
        vibrar();
        var saida = host.animate(
          [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(' + (-dir * 26) + 'px)' }],
          { duration: 110, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
        var feito = false;
        var trocar = function () {
          if (feito) return; feito = true;
          try { saida.cancel(); } catch (e) {}
          var ret = setRegionOriginal.apply(self, args);
          try {
            host.animate(
              [{ opacity: 0, transform: 'translateX(' + (dir * 26) + 'px)' }, { opacity: 1, transform: 'translateX(0)' }],
              { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
          } catch (e) {}
          return ret;
        };
        saida.onfinish = trocar;
        setTimeout(trocar, 170);
      } catch (e) { return setRegionOriginal.apply(self, args); }
    };
  }

  /* ---------- vibração em toques e em avisos ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.pg-btn, .drawer-item, .mes-nav-btn, .btn-hoje, .modal-x, .dia, .tab[data-action], button.gal-card');
    if (t) vibrar();
  }, true);
  if (typeof global.toast === 'function') {
    var toastOriginal = global.toast;
    global.toast = function (msg, tipo) {
      if (tipo === 'sucesso') vibrar('ok'); else if (tipo === 'erro') vibrar('erro');
      return toastOriginal.apply(this, arguments);
    };
  }

  /* ---------- onda de toque (Android) ---------- */
  if (isAndroid) {
    var SEL_ONDA = '.pg-btn, .drawer-item, .tab, .mes-nav-btn, .btn-hoje, .modal-x, .gal-ano';
    var pend = null;
    var cancelarOnda = function () { if (pend) { clearTimeout(pend.t); pend = null; } };
    document.addEventListener('pointerdown', function (e) {
      var el = e.target.closest && e.target.closest(SEL_ONDA);
      if (!el || e.button > 0) return;
      cancelarOnda();
      var x = e.clientX, y = e.clientY;
      pend = { x: x, y: y, t: setTimeout(function () {
        pend = null;
        var r = el.getBoundingClientRect();
        var d = 2 * Math.max(Math.hypot(x - r.left, y - r.top), Math.hypot(r.right - x, y - r.top), Math.hypot(x - r.left, r.bottom - y), Math.hypot(r.right - x, r.bottom - y));
        var s = document.createElement('span');
        s.className = 'nv-ripple';
        s.style.width = s.style.height = d + 'px';
        s.style.left = (x - r.left - d / 2) + 'px';
        s.style.top = (y - r.top - d / 2) + 'px';
        el.classList.add('nv-rh');
        el.appendChild(s);
        s.addEventListener('animationend', function () { s.remove(); if (!el.querySelector('.nv-ripple')) el.classList.remove('nv-rh'); });
      }, 55) };
    }, { passive: true });
    document.addEventListener('pointermove', function (e) { if (pend && Math.hypot(e.clientX - pend.x, e.clientY - pend.y) > 8) cancelarOnda(); }, { passive: true });
    document.addEventListener('pointercancel', cancelarOnda, { passive: true });
  }

  /* ---------- gestos ---------- */
  // arrastar o calendário para o lado troca o mês
  var gx = 0, gy = 0, gt = 0, gAtivo = false;
  document.addEventListener('touchstart', function (e) {
    gAtivo = false;
    if (e.touches.length !== 1 || document.querySelector('.bottom-modal.show') || drawerAberto()) return;
    var t = e.target;
    if (!t.closest || !t.closest('#calendario-box') || t.closest('input, textarea, select')) return;
    gx = e.touches[0].clientX; gy = e.touches[0].clientY; gt = Date.now(); gAtivo = true;
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    if (!gAtivo) return; gAtivo = false;
    var p = e.changedTouches[0];
    var passo = decidirSwipe(p.clientX - gx, p.clientY - gy, Date.now() - gt);
    if (passo && typeof global.mudarMes === 'function') { vibrar(); global.mudarMes(passo); }
  }, { passive: true });

  // arrastar o menu lateral para a esquerda fecha
  (function () {
    var d = $('hamburgerDrawer'); if (!d) return;
    var x0 = 0, y0 = 0, dx = 0, arrastando = false, decidido = false;
    d.addEventListener('touchstart', function (e) {
      if (!drawerAberto() || e.touches.length !== 1) return;
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; arrastando = true; decidido = false;
    }, { passive: true });
    d.addEventListener('touchmove', function (e) {
      if (!arrastando) return;
      var mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
      if (!decidido) {
        if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
        decidido = true;
        if (Math.abs(my) > Math.abs(mx) || mx > 0) { arrastando = false; return; }   // rolagem vertical ou puxão para a direita: ignora
        d.style.transition = 'none';
      }
      dx = Math.min(0, mx);
      d.style.transform = 'translateX(' + dx + 'px)';
    }, { passive: true });
    var soltar = function () {
      if (!arrastando) return; arrastando = false;
      if (!decidido) return;
      var largura = d.offsetWidth || 300;
      if (dx < -largura * 0.28) {
        d.style.transition = 'transform 0.22s cubic-bezier(0.4, 0, 1, 1)';
        d.style.transform = 'translateX(-105%)';
        setTimeout(function () { d.style.transition = ''; d.style.transform = ''; if (typeof closeHamburger === 'function') closeHamburger(); }, 200);
      } else {
        d.style.transition = 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)';
        d.style.transform = '';
        setTimeout(function () { d.style.transition = ''; }, 270);
      }
    };
    d.addEventListener('touchend', soltar, { passive: true });
    d.addEventListener('touchcancel', soltar, { passive: true });
  })();

  /* ---------- teclado: campo focado fica visível ---------- */
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (!t || !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !t.closest || !t.closest('.bottom-modal')) return;
    setTimeout(function () { try { t.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e2) {} }, 320);
  });

  /* ---------- sem menu de contexto do navegador no app instalado ---------- */
  if (standalone) {
    document.addEventListener('contextmenu', function (e) {
      if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
      e.preventDefault();
    });
  }

  /* ---------- aviso de conexão ---------- */
  var pilula = document.createElement('div');
  pilula.id = 'nvOffline'; pilula.setAttribute('role', 'status'); pilula.setAttribute('aria-live', 'polite');
  document.body.appendChild(pilula);
  var estavaOff = false, tPilula = null;
  function conexao() {
    var on = navigator.onLine !== false;
    clearTimeout(tPilula);
    if (!on) { pilula.textContent = 'Sem conexão'; pilula.className = 'show off'; }
    else if (estavaOff) { pilula.textContent = 'Conectado'; pilula.className = 'show on'; tPilula = setTimeout(function () { pilula.className = ''; }, 1800); }
    else { pilula.className = ''; }
    estavaOff = !on;
  }
  global.addEventListener('online', conexao);
  global.addEventListener('offline', conexao);
  conexao();

  sincronizar();
})(typeof window !== 'undefined' ? window : globalThis);
