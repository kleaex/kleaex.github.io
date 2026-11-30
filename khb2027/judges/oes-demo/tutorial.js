// 使い方の説明（スキップ可能）。画面の該当部分を照らし、吹き出しで説明する。
// 最後まで進めるかスキップすると記録し、次回からは自動では出さない。
// 「？ 使い方」でいつでも見直せる（練習試合は最初に戻る）。
(function () {
  'use strict';

  const DONE_KEY = 'khbJudgeDemo.tutorialDone';
  const AUTO_NEXT_MS = 1500; // 操作が済んで ✓ が出てから、自動で次の説明へ進むまで
  const demo = window.KHBDemo;
  const server = demo.server;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const rows = (...names) => () => names.flatMap((name) =>
    $$(`.score-grid [data-row="${name}"]`).filter((el) => !el.hidden));

  const currentSubmission = () => {
    const st = server.getState();
    return st.submissions[st.epoch] || null;
  };
  const bothRevealed = () => {
    const st = server.getState();
    return !!(st.reveal.red && st.reveal.white);
  };

  let revealTimers = [];

  const STEPS = [
    {
      title: '審査員画面のデモシステムへようこそ',
      body: '大会当日は、それぞれの先生方に専用のリンクをお渡しします。ここでは試合の流れに沿って、システムの使い方を確認できます（約2分）。説明は「スキップ」でいつでも閉じられ、画面上部の「？ 使い方」から見直せます。',
      next: 'はじめる',
    },
    {
      targets: () => [$('header')],
      title: '画面の見方',
      body: '上から、審査員名、試合名と対戦名です。対戦は司会席の操作で自動的に切り替わります。',
    },
    {
      targets: rows('haiku'),
      title: '披講された句',
      body: '会場で句が披講されると、この欄に同期して表示されます。披講の前は「披講待ち」です。紅・白どちらから披講するかは、対戦ごとに入れ替わります。',
      hint: '会場での披講を待っています……',
      doneText: '披講されました',
      autoNext: false,
      done: bothRevealed,
      onEnter() {
        // 最初は「披講待ち」のまま見せ、少し待ってから披講順に表示する
        if (bothRevealed()) return;
        revealTimers.push(setTimeout(() => server.revealNext(), 1300));
        revealTimers.push(setTimeout(() => server.revealNext(), 3100));
      },
    },
    {
      targets: rows('works'),
      title: '作品点をつける',
      body: '両チームの作品点を選んでください。システム上は1〜10点を選べますが、俳句甲子園全国大会と同じ水準で点数をつけていただくことをおすすめします。',
      hint: '両方を選ぶと、次の説明に進みます。',
      interactive: true,
      done: () => $('.works[data-side="red"]').value !== '' && $('.works[data-side="white"]').value !== '',
    },
    {
      targets: rows('app'),
      title: '鑑賞点をつける',
      body: '鑑賞点（0〜2点）は、片方のチームにだけつけられます。片方に1点か2点をつけると、もう片方は0点で固定されます。どちらかには必ず1点以上をつけてください。',
      hint: 'どちらかに1点か2点を選ぶと、次の説明に進みます。',
      interactive: true,
      done: () => ['1', '2'].includes($('.app[data-side="red"]').value) || ['1', '2'].includes($('.app[data-side="white"]').value),
    },
    {
      targets: rows('total', 'flag'),
      title: '合計点と旗',
      body: '合計点と旗（◆）は自動で計算されます。合計点が同じときは、作品点の高い方に旗が上がります。',
    },
    {
      targets: () => [$('.submit-area')],
      title: '送信する',
      body: '「送信」を押してください。送信するとボタンが「修正する」に変わります。',
      hint: '送信すると、次の説明に進みます。',
      interactive: true,
      done: () => !!currentSubmission(),
    },
    {
      targets: () => [...rows('works', 'app', 'total', 'flag')(), $('.submit-area')],
      placement: 'top',
      title: '点数を修正する',
      body: '送信後に点数を直すときは、「修正する」を押して点数を選び直し、「修正を送信する」を押します。司会席で確定するまでは、何度でも修正できます。',
      hint: 'どれか1つの点数を変えて送り直すと、次の説明に進みます。',
      interactive: true,
      done: () => { const s = currentSubmission(); return !!(s && s.revision >= 2); },
    },
    {
      targets: () => [$('header')],
      title: '対戦の切り替え',
      body: '当日は、司会席から採点を確定する前に、先生方に入力が完了したかを確認いたします。確定すると「現在は受付停止中です」と表示されます。次の対戦へは司会席で切り替え、入力欄は自動で空に戻ります。審査員の先生方が操作する必要はありません。',
      // ここでは確定しない。説明を閉じたあと、司会席役が「よろしいでしょうか」→「判定！」で確定する
    },
    {
      title: '説明は以上です',
      body: 'このあと、練習試合が、司会の進行に合わせて自動で進みます。中堅戦・大将戦も採点してみてください。',
      next: '練習試合を続ける',
    },
  ];

  const root = $('#tourRoot');
  let index = -1;
  let active = false;
  let advanceTimer = null;
  let doneOnEnter = false;
  let rafId = null;
  let lastFocus = null;

  root.innerHTML = `
    <div class="tour-blocker" hidden></div>
    <div class="tour-spot" hidden></div>
    <div class="tour-card" role="dialog" aria-modal="false" aria-labelledby="tourTitle" tabindex="-1" hidden>
      <p class="tour-count" id="tourCount"></p>
      <h3 class="tour-title" id="tourTitle"></h3>
      <p class="tour-body" id="tourBody"></p>
      <p class="tour-hint" id="tourHint" aria-live="polite"></p>
      <div class="tour-actions">
        <button type="button" class="tour-skip" data-tour="skip">スキップ</button>
        <span class="tour-spacer"></span>
        <button type="button" class="tour-back" data-tour="back">戻る</button>
        <button type="button" class="tour-next" data-tour="next">次へ</button>
      </div>
    </div>`;

  const blocker = root.querySelector('.tour-blocker');
  const spot = root.querySelector('.tour-spot');
  const card = root.querySelector('.tour-card');
  const hintEl = root.querySelector('#tourHint');
  const backBtn = root.querySelector('[data-tour="back"]');
  const nextBtn = root.querySelector('[data-tour="next"]');

  function targetsOf(step) {
    return step.targets ? step.targets().filter(Boolean) : [];
  }

  function unionRect(els) {
    const rects = els.map((el) => el.getBoundingClientRect()).filter((r) => r.width || r.height);
    if (!rects.length) return null;
    const top = Math.min(...rects.map((r) => r.top));
    const left = Math.min(...rects.map((r) => r.left));
    const bottom = Math.max(...rects.map((r) => r.bottom));
    const right = Math.max(...rects.map((r) => r.right));
    return { top, left, bottom, right, width: right - left, height: bottom - top };
  }

  function position() {
    if (!active) return;
    const step = STEPS[index];
    const rect = unionRect(targetsOf(step));
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const pad = 6;

    blocker.classList.toggle('is-dim', !rect);
    if (!rect) {
      spot.hidden = true;
      card.classList.add('is-center');
      card.style.top = '';
      card.style.left = '';
      return;
    }

    card.classList.remove('is-center');
    spot.hidden = false;
    spot.style.top = `${rect.top - pad}px`;
    spot.style.left = `${rect.left - pad}px`;
    spot.style.width = `${rect.width + pad * 2}px`;
    spot.style.height = `${rect.height + pad * 2}px`;

    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let top;
    let left = rect.left + rect.width / 2 - cw / 2;
    if (step.placement === 'top') {
      // 照らす範囲が広い段階は、吹き出しを画面の上端に固定して操作部分を隠さない
      top = margin;
      left = (vw - cw) / 2;
    } else if (rect.bottom + pad + margin + ch <= vh) top = rect.bottom + pad + margin;
    else if (rect.top - pad - margin - ch >= 0) top = rect.top - pad - margin - ch;
    else top = vh - ch - margin; // どちらにも入らなければ画面下に寄せる
    left = Math.min(Math.max(margin, left), vw - cw - margin);
    card.style.top = `${Math.max(margin, top)}px`;
    card.style.left = `${left}px`;
  }

  function trackPosition() {
    cancelAnimationFrame(rafId);
    const loop = () => { position(); rafId = requestAnimationFrame(loop); };
    rafId = requestAnimationFrame(loop);
  }

  function renderHint(step, done) {
    hintEl.classList.toggle('is-done', done);
    if (done) {
      const label = step.doneText || 'できました';
      hintEl.innerHTML = '<span class="tour-check" aria-hidden="true">✓</span>';
      const text = document.createElement('span');
      if (step.doneText) text.textContent = label;
      else { text.className = 'sr-only'; text.textContent = label; }
      hintEl.appendChild(text);
      hintEl.hidden = false;
      return;
    }
    hintEl.textContent = step.hint || '';
    hintEl.hidden = !step.hint;
  }

  function show(i) {
    clearTimeout(advanceTimer);
    index = i;
    const step = STEPS[index];
    if (step.onEnter) step.onEnter();

    root.querySelector('#tourCount').textContent = `${index + 1} / ${STEPS.length}`;
    root.querySelector('#tourTitle').textContent = step.title;
    root.querySelector('#tourBody').textContent = step.body;
    renderHint(step, false);
    backBtn.hidden = index === 0;
    nextBtn.textContent = step.next || '次へ';
    nextBtn.disabled = !!step.done; // 披講や操作が済むまでは「次へ」を押せない（checkDone で有効化）
    blocker.hidden = !!step.interactive; // 操作してもらう段階だけ画面に触れられる

    const els = targetsOf(step);
    if (els.length) {
      els[0].scrollIntoView({ block: step.placement === 'top' ? 'end' : 'center', behavior: 'smooth' });
    }
    card.focus({ preventScroll: true });
    // 「戻る」で操作済みの段階に戻った場合は、自動では先へ進めない
    doneOnEnter = !!(step.done && step.done());
    checkDone();
  }

  // 条件を満たしたら ✓ を出し、操作してもらう段階では少し待って自動で次へ。
  function checkDone() {
    if (!active) return;
    const step = STEPS[index];
    if (!step.done || !step.done()) return;
    renderHint(step, true);
    nextBtn.disabled = false;
    if (doneOnEnter || step.autoNext === false) return;
    clearTimeout(advanceTimer);
    const at = index;
    advanceTimer = setTimeout(() => { if (active && index === at) next(); }, AUTO_NEXT_MS);
  }

  function next() {
    if (index >= STEPS.length - 1) finish();
    else show(index + 1);
  }

  function start() {
    if (active) return;
    active = true;
    lastFocus = document.activeElement;
    demo.pause('tutorial');
    document.body.classList.add('tour-open');
    card.hidden = false;
    trackPosition();
    show(0);
  }

  function finish() {
    active = false;
    clearTimeout(advanceTimer);
    revealTimers.forEach(clearTimeout);
    revealTimers = [];
    cancelAnimationFrame(rafId);
    localStorage.setItem(DONE_KEY, '1');
    blocker.hidden = true;
    spot.hidden = true;
    card.hidden = true;
    document.body.classList.remove('tour-open');
    demo.resume('tutorial');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tour]');
    if (!btn) return;
    if (btn.dataset.tour === 'skip') finish();
    else if (btn.dataset.tour === 'back') show(Math.max(0, index - 1));
    else next();
  });

  document.addEventListener('keydown', (e) => {
    if (active && e.key === 'Escape') finish();
  });
  document.addEventListener('change', checkDone);
  server.subscribe(() => setTimeout(checkDone, 0));

  $('#helpBtn').addEventListener('click', () => {
    if (active) return;
    if (!demo.hasProgress()) { start(); return; }
    if (window.confirm('練習試合を最初に戻して、使い方の説明を始めます。よろしいですか？')) demo.restart(true);
  });

  const requested = demo.takeTutorialRequest();
  if (requested || localStorage.getItem(DONE_KEY) !== '1') {
    if (!demo.hasProgress()) start();
  }
})();
