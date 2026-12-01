(function () {
  'use strict';

  var STORAGE_READING_MODE = 'privacidade_reading_mode';
  var STORAGE_CHECKLIST = 'privacidade_checklist_v1';

  function safeStorageGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      // Ignora erro caso armazenamento local esteja indisponível
    }
  }

  // Respeita a preferência do sistema por menos movimento em todas as animações.
  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  // Anima a altura de um painel do accordion mantendo o atributo `hidden`
  // como fonte da verdade (painel fechado fica fora da ordem de tabulação e
  // dos leitores de tela). Sem suporte a Web Animations, alterna direto.
  function animatePanel(panel, expand) {
    if (panel._animation) {
      panel._animation.cancel();
      panel._animation = null;
    }

    if (prefersReducedMotion() || typeof panel.animate !== 'function') {
      panel.hidden = !expand;
      return;
    }

    if (expand) {
      panel.hidden = false;
    } else if (panel.hidden) {
      return;
    }

    var styles = window.getComputedStyle(panel);
    var open = {
      height: panel.scrollHeight + 'px',
      paddingTop: styles.paddingTop,
      paddingBottom: styles.paddingBottom,
      opacity: 1
    };
    var closed = { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0 };
    var frames = expand ? [closed, open] : [open, closed];

    var animation = panel.animate(frames, {
      duration: 280,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
    });
    panel._animation = animation;

    animation.onfinish = function () {
      panel._animation = null;
      if (!expand) {
        panel.hidden = true;
      }
    };
  }

  // Barra fina no topo do cabeçalho que indica quanto da página já foi lida.
  function initReadingProgress() {
    var bar = document.getElementById('reading-progress-bar');
    if (!bar) return;

    var ticking = false;

    function update() {
      var scrollable = document.documentElement.scrollHeight - window.innerHeight;
      var ratio = scrollable > 0 ? Math.min(window.scrollY / scrollable, 1) : 0;
      bar.style.transform = 'scaleX(' + ratio + ')';
      ticking = false;
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate);
    update();
  }

  function initReadingMode() {
    var toggleBtn = document.getElementById('reading-mode-toggle');
    if (!toggleBtn) return;

    function applyState(enabled) {
      document.documentElement.dataset.readingMode = enabled ? 'true' : 'false';
      toggleBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      var label = toggleBtn.querySelector('span');
      if (label) {
        label.textContent = enabled ? 'Desativar Alto Contraste' : 'Modo Leitura / Alto Contraste';
      }
    }

    var saved = safeStorageGet(STORAGE_READING_MODE) === 'true';
    applyState(saved);

    toggleBtn.addEventListener('click', function () {
      var next = document.documentElement.dataset.readingMode !== 'true';
      applyState(next);
      safeStorageSet(STORAGE_READING_MODE, String(next));
    });
  }

  function initMobileNav() {
    var navToggle = document.getElementById('nav-toggle');
    var navMenu = document.getElementById('nav-menu');
    if (!navToggle || !navMenu) return;

    var navLinks = Array.prototype.slice.call(navMenu.querySelectorAll('a[href^="#"]'));

    function closeMenu() {
      navMenu.classList.remove('is-open');
      navToggle.setAttribute('aria-expanded', 'false');
    }

    navToggle.addEventListener('click', function () {
      var willOpen = !navMenu.classList.contains('is-open');
      navMenu.classList.toggle('is-open', willOpen);
      navToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });

    navLinks.forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && navMenu.classList.contains('is-open')) {
        closeMenu();
        navToggle.focus();
      }
    });

    if ('IntersectionObserver' in window) {
      var sectionMap = {};
      navLinks.forEach(function (link) {
        var targetId = link.getAttribute('href').slice(1);
        var section = document.getElementById(targetId);
        if (section) {
          sectionMap[targetId] = link;
        }
      });

      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              navLinks.forEach(function (item) {
                item.removeAttribute('aria-current');
              });
              var activeLink = sectionMap[entry.target.id];
              if (activeLink) {
                activeLink.setAttribute('aria-current', 'location');
              }
            }
          });
        },
        { rootMargin: '-30% 0px -55% 0px' }
      );

      Object.keys(sectionMap).forEach(function (id) {
        var el = document.getElementById(id);
        if (el) observer.observe(el);
      });
    }
  }

  function initModules() {
    var moduleCards = Array.prototype.slice.call(document.querySelectorAll('.module-card'));
    var filterTabs = Array.prototype.slice.call(document.querySelectorAll('.filter-tab'));
    var toggleAllBtn = document.getElementById('toggle-all-modules');
    var countEl = document.getElementById('modules-count');

    if (!moduleCards.length) return;

    function setCardExpanded(card, expanded) {
      var trigger = card.querySelector('.module-trigger');
      var panel = card.querySelector('.module-panel');
      if (!trigger || !panel) return;
      trigger.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      animatePanel(panel, expanded);
    }

    function updateToggleAllButton() {
      if (!toggleAllBtn) return;
      var visibleCards = moduleCards.filter(function (card) {
        return !card.hidden;
      });
      var allExpanded =
        visibleCards.length > 0 &&
        visibleCards.every(function (card) {
          var trigger = card.querySelector('.module-trigger');
          return trigger && trigger.getAttribute('aria-expanded') === 'true';
        });
      toggleAllBtn.textContent = allExpanded ? 'Recolher todos' : 'Expandir todos';
    }

    moduleCards.forEach(function (card) {
      var trigger = card.querySelector('.module-trigger');
      if (!trigger) return;

      trigger.addEventListener('click', function () {
        var isExpanded = trigger.getAttribute('aria-expanded') === 'true';
        setCardExpanded(card, !isExpanded);
        updateToggleAllButton();
      });
    });

    filterTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var filter = tab.getAttribute('data-filter');

        filterTabs.forEach(function (item) {
          var active = item === tab;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-selected', active ? 'true' : 'false');
        });

        var visibleCount = 0;
        moduleCards.forEach(function (card) {
          var matches = filter === 'all' || card.getAttribute('data-category') === filter;
          card.hidden = !matches;
          if (matches) {
            visibleCount += 1;
          }
        });

        if (countEl) {
          countEl.textContent =
            visibleCount === 1 ? 'Exibindo 1 módulo' : 'Exibindo ' + visibleCount + ' módulos';
        }
        updateToggleAllButton();
      });
    });

    if (toggleAllBtn) {
      toggleAllBtn.addEventListener('click', function () {
        var visibleCards = moduleCards.filter(function (card) {
          return !card.hidden;
        });
        var shouldExpand = toggleAllBtn.textContent === 'Expandir todos';
        visibleCards.forEach(function (card) {
          setCardExpanded(card, shouldExpand);
        });
        updateToggleAllButton();
      });
    }

    updateToggleAllButton();
  }

  function initCaseSimulator() {
    var caseTabs = Array.prototype.slice.call(document.querySelectorAll('.case-tab'));
    var casePanels = Array.prototype.slice.call(document.querySelectorAll('.case-panel'));
    var revealButtons = Array.prototype.slice.call(document.querySelectorAll('.reveal-case-btn'));

    if (!caseTabs.length) return;

    function activateTab(targetTab) {
      var panelId = targetTab.getAttribute('aria-controls');
      caseTabs.forEach(function (tab) {
        var selected = tab === targetTab;
        tab.classList.toggle('is-active', selected);
        tab.setAttribute('aria-selected', selected ? 'true' : 'false');
      });
      casePanels.forEach(function (panel) {
        panel.hidden = panel.id !== panelId;
      });
    }

    caseTabs.forEach(function (tab, index) {
      tab.addEventListener('click', function () {
        activateTab(tab);
      });

      tab.addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        var nextIndex =
          event.key === 'ArrowRight'
            ? (index + 1) % caseTabs.length
            : (index - 1 + caseTabs.length) % caseTabs.length;
        caseTabs[nextIndex].focus();
        activateTab(caseTabs[nextIndex]);
      });
    });

    revealButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var targetId = btn.getAttribute('aria-controls');
        var solution = targetId ? document.getElementById(targetId) : null;
        if (!solution) return;

        var willReveal = solution.hidden;
        solution.hidden = !willReveal;
        btn.setAttribute('aria-expanded', willReveal ? 'true' : 'false');
        btn.textContent = willReveal
          ? 'Ocultar conduta recomendada'
          : 'Revelar conduta legal e preventiva';
      });
    });
  }

  function initChecklist() {
    var checkboxes = Array.prototype.slice.call(document.querySelectorAll('.guide-check'));
    var progressText = document.getElementById('checklist-progress-text');
    var progressBar = document.getElementById('checklist-progress-bar');
    var progressContainer = document.getElementById('checklist-progressbar');
    var resetBtn = document.getElementById('reset-checklist');

    if (!checkboxes.length) return;

    function loadSavedState() {
      var raw = safeStorageGet(STORAGE_CHECKLIST);
      if (!raw) return {};
      try {
        return JSON.parse(raw) || {};
      } catch (e) {
        return {};
      }
    }

    function saveState() {
      var state = {};
      checkboxes.forEach(function (cb) {
        var id = cb.getAttribute('data-check-id');
        if (id && cb.checked) {
          state[id] = true;
        }
      });
      safeStorageSet(STORAGE_CHECKLIST, JSON.stringify(state));
    }

    function updateProgress() {
      var total = checkboxes.length;
      var checkedCount = checkboxes.filter(function (cb) {
        return cb.checked;
      }).length;
      var percent = total ? Math.round((checkedCount / total) * 100) : 0;

      if (progressText) {
        progressText.textContent = checkedCount + ' de ' + total + ' itens verificados';
      }
      if (progressBar) {
        progressBar.style.width = percent + '%';
      }
      if (progressContainer) {
        progressContainer.setAttribute('aria-valuenow', String(checkedCount));
      }
    }

    var savedState = loadSavedState();
    checkboxes.forEach(function (cb) {
      var id = cb.getAttribute('data-check-id');
      if (id && savedState[id]) {
        cb.checked = true;
      }
      cb.addEventListener('change', function () {
        saveState();
        updateProgress();
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        checkboxes.forEach(function (cb) {
          cb.checked = false;
        });
        saveState();
        updateProgress();
      });
    }

    updateProgress();
  }

  // --------------------------------------------------------------------------
  // Quiz Rápido: "Você está seguro nas redes?" (5 cenários da cartilha)
  // --------------------------------------------------------------------------
  var QUIZ_QUESTIONS = [
    {
      topic: 'Imagem e Consentimento',
      question:
        'Um colega envia no grupo da turma uma fotografia constrangedora de outro estudante. Qual é a conduta correta?',
      options: [
        'Encaminhar apenas para amigos próximos avisando que é brincadeira.',
        'Não repassar a imagem, registrar o ocorrido de forma segura, solicitar a remoção, denunciar na plataforma e procurar a escola e os responsáveis.',
        'Responder com outra imagem do colega para defender quem foi exposto.'
      ],
      correctIndex: 1,
      legalFeedback:
        'Fundamentação jurídica: LGPD (Lei nº 13.709/2018) e ECA (Lei nº 8.069/1990 — ECA Digital). A imagem e a voz de crianças e adolescentes são dados pessoais sensíveis que exigem consentimento específico dos responsáveis. Compartilhar fotos constrangedoras amplia o dano e pode gerar responsabilização.'
    },
    {
      topic: 'Senhas e Códigos',
      question:
        'Você recebe mensagem de um amigo ou suposto funcionário da plataforma pedindo o código de verificação que chegou no seu celular. O que fazer?',
      options: [
        'Nunca fornecer o código; acessar o aplicativo diretamente, alterar a senha se necessário e verificar os dispositivos conectados.',
        'Informar o código apenas se o pedido vier da conta de uma pessoa conhecida.',
        'Enviar captura de tela do código para evitar o bloqueio do perfil.'
      ],
      correctIndex: 0,
      legalFeedback:
        'Fundamentação jurídica: LGPD, arts. 5º, 6º, 11 e 14 (princípios de segurança e prevenção) e Código Penal, art. 171. Códigos de recuperação e verificação são pessoais e nunca devem ser compartilhados por mensagem.'
    },
    {
      topic: 'Localização e Rotina',
      question:
        'Antes de publicar uma foto de uma criança saindo da escola, com uniforme visível e marcação de localização em tempo real, qual deve ser o cuidado?',
      options: [
        'Não há risco se o perfil for privado apenas para seguidores conhecidos.',
        'É seguro postar desde que o nome completo da criança não apareça na legenda.',
        'Evitar publicar localização em tempo real, uniforme escolar, fachadas, placas ou horários fixos, revisando as permissões de GPS dos aplicativos.'
      ],
      correctIndex: 2,
      legalFeedback:
        'Fundamentação jurídica: Constituição Federal (arts. 5º, X, e 227), ECA (proteção integral e melhor interesse) e LGPD (princípios da necessidade e prevenção). Expor trajetos e rotinas de crianças facilita abordagens indesejadas.'
    },
    {
      topic: 'Golpes e Perfis Falsos',
      question:
        'Um perfil com o nome e a foto de um familiar pede uma transferência urgente via Pix por mensagem e solicita segredo. Qual é a atitude preventiva indicada?',
      options: [
        'Transferir o valor imediatamente para ajudar e confirmar depois.',
        'Não transferir valores antes de confirmar por ligação ou canal já conhecido, denunciar o perfil falso e avisar a pessoa imitada.',
        'Clicar no link enviado pelo perfil para conferir os dados bancários da cobrança.'
      ],
      correctIndex: 1,
      legalFeedback:
        'Fundamentação jurídica: Código Penal, art. 171 (quando presentes os elementos do delito), LGPD e Marco Civil da Internet (Lei nº 12.965/2014). A aparência do perfil não comprova a identidade.'
    },
    {
      topic: 'Cyberbullying e Violência Digital',
      question:
        'Diante de intimidação sistemática digital (humilhações, discriminação ou constrangimentos recorrentes contra um estudante), qual é a resposta responsável?',
      options: [
        'Revidar com novas ofensas no mesmo grupo para interromper os ataques.',
        'Apagar tudo e não contar a ninguém, pois violência digital é apenas brincadeira.',
        'Não revidar, preservar evidências com segurança, bloquear agressores, denunciar na plataforma e buscar acolhimento com família e escola.'
      ],
      correctIndex: 2,
      legalFeedback:
        'Fundamentação jurídica: Lei nº 13.185/2015 (Programa de Combate à Intimidação Sistemática) e Lei nº 14.811/2024 (tipificação do cyberbullying no Código Penal). Violência digital não é brincadeira.'
    }
  ];

  // Controla a navegação entre as 5 perguntas e exibe a pontuação e o
  // feedback jurídico detalhado apenas após a conclusão do teste.
  function initQuiz() {
    var stageEl = document.getElementById('quiz-stage');
    var resultEl = document.getElementById('quiz-result');
    var stepLabel = document.getElementById('quiz-step-label');
    var topicBadge = document.getElementById('quiz-topic-badge');
    var progressBar = document.getElementById('quiz-progress-bar');
    var progressContainer = document.getElementById('quiz-progressbar');
    var questionText = document.getElementById('quiz-question-text');
    var optionsContainer = document.getElementById('quiz-options');
    var errorEl = document.getElementById('quiz-error');
    var prevBtn = document.getElementById('quiz-prev-btn');
    var nextBtn = document.getElementById('quiz-next-btn');
    var restartBtn = document.getElementById('quiz-restart-btn');
    var scoreBadge = document.getElementById('quiz-score-badge');
    var scoreTitle = document.getElementById('quiz-score-title');
    var scoreMessage = document.getElementById('quiz-score-message');
    var feedbackList = document.getElementById('quiz-feedback-list');

    if (!stageEl || !resultEl || !optionsContainer) return;

    var total = QUIZ_QUESTIONS.length;
    var currentIndex = 0;
    var answers = new Array(total).fill(null);

    function renderQuestion() {
      var item = QUIZ_QUESTIONS[currentIndex];
      var selected = answers[currentIndex];
      var step = currentIndex + 1;

      if (stepLabel) {
        stepLabel.textContent = 'Pergunta ' + step + ' de ' + total;
      }
      if (topicBadge) {
        topicBadge.textContent = item.topic;
      }
      if (progressBar) {
        progressBar.style.width = Math.round((step / total) * 100) + '%';
      }
      if (progressContainer) {
        progressContainer.setAttribute('aria-valuenow', String(step));
      }
      if (questionText) {
        questionText.textContent = step + '. ' + item.question;
      }
      if (errorEl) {
        errorEl.hidden = true;
      }

      optionsContainer.textContent = '';
      item.options.forEach(function (optText, optIndex) {
        var label = document.createElement('label');
        label.className = 'quiz-option' + (selected === optIndex ? ' is-selected' : '');

        var radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = 'quiz-answer';
        radio.value = String(optIndex);
        radio.checked = selected === optIndex;

        var span = document.createElement('span');
        span.className = 'quiz-option-text';
        span.textContent = optText;

        label.appendChild(radio);
        label.appendChild(span);
        optionsContainer.appendChild(label);
      });

      if (prevBtn) {
        prevBtn.hidden = currentIndex === 0;
      }
      if (nextBtn) {
        nextBtn.textContent =
          currentIndex === total - 1 ? 'Finalizar e ver resultado' : 'Próxima pergunta';
      }
    }

    function renderResults() {
      var score = 0;
      QUIZ_QUESTIONS.forEach(function (q, idx) {
        if (answers[idx] === q.correctIndex) {
          score += 1;
        }
      });

      var summaryTitle;
      var summaryMessage;
      if (score === total) {
        summaryTitle = 'Excelente nível de proteção digital!';
        summaryMessage =
          'Você acertou todas as questões e demonstrou domínio das condutas preventivas e jurídicas da cartilha.';
      } else if (score >= 3) {
        summaryTitle = 'Bom caminho! Fique atento aos detalhes legais.';
        summaryMessage =
          'Você já aplica boas práticas de segurança, mas vale revisar abaixo os pontos em que houve dúvida.';
      } else {
        summaryTitle = 'Atenção: vale revisar a cartilha com calma.';
        summaryMessage =
          'Confira o feedback jurídico de cada cenário para proteger melhor seus dados, imagens e contas.';
      }

      if (scoreBadge) {
        scoreBadge.textContent = score + ' de ' + total + ' acertos';
      }
      if (scoreTitle) {
        scoreTitle.textContent = summaryTitle;
      }
      if (scoreMessage) {
        scoreMessage.textContent = summaryMessage;
      }

      if (feedbackList) {
        feedbackList.textContent = '';
        QUIZ_QUESTIONS.forEach(function (q, idx) {
          var chosen = answers[idx];
          var isCorrect = chosen === q.correctIndex;

          var li = document.createElement('li');
          li.className = 'quiz-feedback-item' + (isCorrect ? ' is-correct' : ' is-wrong');

          var status = document.createElement('span');
          status.className = 'quiz-feedback-status';
          status.textContent =
            (isCorrect ? 'Resposta correta' : 'Ponto de atenção') + ' • ' + q.topic;

          var qTitle = document.createElement('p');
          qTitle.className = 'quiz-feedback-question';
          qTitle.textContent = idx + 1 + '. ' + q.question;

          var answerLine = document.createElement('p');
          answerLine.className = 'quiz-feedback-answer';
          answerLine.textContent = isCorrect
            ? 'Sua resposta: ' + q.options[chosen]
            : 'Sua resposta: ' +
              q.options[chosen] +
              ' | Conduta recomendada: ' +
              q.options[q.correctIndex];

          var lawLine = document.createElement('p');
          lawLine.className = 'quiz-feedback-law';
          lawLine.textContent = q.legalFeedback;

          li.appendChild(status);
          li.appendChild(qTitle);
          li.appendChild(answerLine);
          li.appendChild(lawLine);
          feedbackList.appendChild(li);
        });
      }

      stageEl.hidden = true;
      resultEl.hidden = false;
      if (scoreTitle) {
        scoreTitle.setAttribute('tabindex', '-1');
        scoreTitle.focus();
      }
    }

    // Delegação única evita re-registrar listeners a cada troca de pergunta.
    optionsContainer.addEventListener('change', function (event) {
      var target = event.target;
      if (!target || target.name !== 'quiz-answer') return;
      answers[currentIndex] = Number(target.value);
      if (errorEl) {
        errorEl.hidden = true;
      }
      Array.prototype.slice
        .call(optionsContainer.querySelectorAll('.quiz-option'))
        .forEach(function (optLabel, idx) {
          optLabel.classList.toggle('is-selected', idx === answers[currentIndex]);
        });
    });

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        if (currentIndex > 0) {
          currentIndex -= 1;
          renderQuestion();
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        if (answers[currentIndex] === null) {
          if (errorEl) {
            errorEl.hidden = false;
          }
          return;
        }
        if (currentIndex < total - 1) {
          currentIndex += 1;
          renderQuestion();
        } else {
          renderResults();
        }
      });
    }

    if (restartBtn) {
      restartBtn.addEventListener('click', function () {
        currentIndex = 0;
        answers = new Array(total).fill(null);
        resultEl.hidden = true;
        stageEl.hidden = false;
        renderQuestion();
        var firstRadio = optionsContainer.querySelector('input[type="radio"]');
        if (firstRadio) {
          firstRadio.focus();
        }
      });
    }

    renderQuestion();
  }

  // --------------------------------------------------------------------------
  // Modal do "Bilhete / Guia Rápido" para impressão e compartilhamento
  // --------------------------------------------------------------------------
  function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text);
    }

    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      try {
        var ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (ok) {
          resolve();
        } else {
          reject(new Error('copy_failed'));
        }
      } catch (err) {
        document.body.removeChild(area);
        reject(err);
      }
    });
  }

  function initBilheteModal() {
    var modal = document.getElementById('bilhete-modal');
    var openBtn = document.getElementById('open-bilhete-btn');
    var closeX = document.getElementById('close-bilhete-x');
    var closeBtn = document.getElementById('close-bilhete-btn');
    var printBtn = document.getElementById('print-bilhete-btn');
    var copyBtn = document.getElementById('copy-bilhete-btn');
    var copyStatus = document.getElementById('bilhete-copy-status');
    var modalTitle = document.getElementById('bilhete-modal-title');

    if (!modal || !openBtn) return;

    var lastFocused = null;
    var FOCUSABLE_SELECTOR =
      'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

    var BILHETE_SHARE_TEXT = [
      'BILHETE / GUIA RÁPIDO — PRIVACIDADE E SEGURANÇA NAS REDES SOCIAIS',
      'Projeto de Extensão • Direito 1º Período • Celso Lisboa (Polo Campo Grande)',
      '',
      'PASSOS IMEDIATOS (SE ALGO ACONTECER):',
      '1. Não compartilhe nem revide ofensas ou fotos constrangedoras (imagens íntimas de menores: não baixe nem redistribua).',
      '2. Não ceda às exigências: em ameaças ou pedidos urgentes de dinheiro/códigos, interrompa o contato e não transfira valores.',
      '3. Preserve registros com segurança (links, perfis, datas e protocolos).',
      '4. Bloqueie, denuncie na plataforma e procure imediatamente familiares, escola ou adulto de confiança.',
      '',
      'PREVENÇÃO NO DIA A DIA:',
      '- Antes de publicar: não exponha endereço, escola, uniforme, documentos, horários ou terceiros sem autorização.',
      '- Conta protegida: use senha exclusiva, ative autenticação em duas etapas e nunca envie códigos de verificação.',
      '',
      'CANAIS DE EMERGÊNCIA E DENÚNCIA:',
      '- Disque 100: Violações de direitos de crianças e adolescentes (gratuito).',
      '- Polícia — 190: Emergência imediata e risco atual.',
      '- ANPD (www.gov.br/anpd): Orientações sobre proteção de dados pessoais.'
    ].join('\n');

    function clearPrintMode() {
      document.body.classList.remove('is-printing-bilhete');
    }

    function openModal() {
      lastFocused = document.activeElement;
      modal.hidden = false;
      document.body.classList.add('modal-open');
      if (copyStatus) {
        copyStatus.textContent = '';
      }
      if (modalTitle) {
        modalTitle.focus();
      }
    }

    function closeModal() {
      modal.hidden = true;
      document.body.classList.remove('modal-open');
      clearPrintMode();
      if (lastFocused && typeof lastFocused.focus === 'function') {
        lastFocused.focus();
      }
    }

    openBtn.addEventListener('click', openModal);

    if (closeX) {
      closeX.addEventListener('click', closeModal);
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }

    modal.addEventListener('click', function (event) {
      var target = event.target;
      if (target && target.getAttribute('data-close-bilhete') === 'true') {
        closeModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (modal.hidden) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }

      if (event.key === 'Tab') {
        var focusables = Array.prototype.slice.call(modal.querySelectorAll(FOCUSABLE_SELECTOR));
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];

        if (event.shiftKey && (document.activeElement === first || document.activeElement === modalTitle)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    if (printBtn) {
      printBtn.addEventListener('click', function () {
        document.body.classList.add('is-printing-bilhete');
        window.print();
      });
    }

    window.addEventListener('afterprint', clearPrintMode);

    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyTextToClipboard(BILHETE_SHARE_TEXT)
          .then(function () {
            if (copyStatus) {
              copyStatus.textContent =
                'Resumo copiado! Agora você pode colar no WhatsApp, mural escolar ou e-mail.';
            }
          })
          .catch(function () {
            if (copyStatus) {
              copyStatus.textContent =
                'Não foi possível copiar automaticamente. Use o botão Imprimir / Salvar PDF.';
            }
          });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    initReadingMode();
    initReadingProgress();
    initMobileNav();
    initModules();
    initCaseSimulator();
    initQuiz();
    initChecklist();
    initBilheteModal();
  });
})();
