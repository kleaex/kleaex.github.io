// 使い方の説明（スキップ可能）。画面の該当部分を照らし、吹き出しで説明する。
// 最後まで進めるかスキップすると記録し、次回からは自動では出さない。
// 「？ 使い方」でいつでも見直せる（練習試合は最初に戻る）。
(function () {
  'use strict';

  const DONE_KEY = 'khbJudgeDemo.tutorialDone';
  const demo = window.KHBDemo;
  const server = demo.server;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const row = (name) => () => $$(`.score-grid [data-row="${name}"]`).filter((el) => !el.hidden);

  const currentSubmission = () => {
    const st = server.getState();
    return st.submissions[st.epoch] || null;
  };

  const STEPS = [
    {
      title: '審査員画面の練習へようこそ',
      body: '本番の審査員画面と同じ画面で、採点から送信までを練習できます（約1分）。説明は「スキップ」でいつでも閉じられ、右上の「？ 使い方」から見直せます。',
      next: 'はじめる',
    },
    {
      targets: () => [$('header')],
      title: '画面の見方',
      body: '上から、審査員名、試合名と対戦名です。対戦は運営の操作で自動的に切り替わります。',
    },
    {
      targets: row('haiku'),
      title: '披講された句',
      body: '会場で披講された句が、紅・白それぞれここに出ます。披講の前は「披講待ち」と表示されます。',
      onEnter() { server.reveal('red'); server.reveal('white'); },
    },
    {
      targets: row('works'),
      title: '作品点をつける',
      body: '両チームの作品点を、1〜10点から選んでください。',
      hint: '両方を選ぶと、次の説明に進みます。',
      interactive: true,
      done: () => $('.works[data-side="red"]').value !== '' && $('.works[data-side="white"]').value !== '',
    },
    {
      targets: row('app'),
      title: '鑑賞点をつける',
      body: '鑑賞点（0〜2点）は、片方のチームにだけつけられます。片方に1点か2点をつけると、もう片方は0点で固定されます。どちらかには必ず1点以上をつけてください。',
      hint: 'どちらかに1点か2点を選ぶと、次の説明に進みます。',
      interactive: true,
      done: () => ['1', '2'].includes($('.app[data-side="red"]').value) || ['1', '2'].includes($('.app[data-side="white"]').value),
    },
    {
      targets: () => [...row('total')(), ...row('flag')()],
      title: '合計点と旗',
      body: '合計点と旗（◆）は自動で計算されます。合計点が同じときは、作品点の高い方に旗がつきます。',
    },
    {
      targets: () => [$('.submit-area')],
      title: '送信する',
      body: '「送信」を押してください。送信するとボタンが「修正する」に変わります。運営が確定するまでは、何度でも修正して送り直せます。',
      hint: '送信すると、次の説明に進みます。',
      interactive: true,
      done: () => !!currentSubmission(),
    },
    {
      targets: () => [$('header')],
      title: '対戦の切り替え',
      body: '運営が採点を確定すると「現在は受付停止中です」と表示されます。次の対戦へは運営が切り替え、入力欄は自動で空に戻ります。審査員が操作する必要はありません。',
      onEnter() { if (currentSubmission()) server.confirm(); },
    },
    {
      title: '説明は以上です',
      body: 'このあと練習試合が自動で進みます。中堅戦・大将戦も採点してみてください。運営役の操作は、画面下の「運営の操作（練習用）」から自分で進めることもできます。',
      next: '練習を続ける',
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
      <p class="tour-hint" id="tourHint"></p>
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
    if (rect.bottom + pad + margin + ch <= vh) top = rect.bottom + pad + margin;
    else if (rect.top - pad - margin - ch >= 0) top = rect.top - pad - margin - ch;
    else top = vh - ch - margin; // どちらにも入らなければ画面下に寄せる
    let left = rect.left + rect.width / 2 - cw / 2;
    left = Math.min(Math.max(margin, left), vw - cw - margin);
    card.style.top = `${Math.max(margin, top)}px`;
    card.style.left = `${left}px`;
  }

  function trackPosition() {
    cancelAnimationFrame(rafId);
    const loop = () => { position(); rafId = requestAnimationFrame(loop); };
    rafId = requestAnimationFrame(loop);
  }

  function show(i) {
    clearTimeout(advanceTimer);
    index = i;
    const step = STEPS[index];
    if (step.onEnter) step.onEnter();

    root.querySelector('#tourCount').textContent = `${index + 1} / ${STEPS.length}`;
    root.querySelector('#tourTitle').textContent = step.title;
    root.querySelector('#tourBody').textContent = step.body;
    const hintEl = root.querySelector('#tourHint');
    hintEl.textContent = step.hint || '';
    hintEl.hidden = !step.hint;
    hintEl.classList.remove('is-done');
    backBtn.hidden = index === 0;
    nextBtn.textContent = step.next || '次へ';
    blocker.hidden = !!step.interactive; // 操作してもらう段階だけ画面に触れられる

    const els = targetsOf(step);
    if (els.length) els[0].scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.focus({ preventScroll: true });
    // 「戻る」で操作済みの段階に戻った場合は、自動では先へ進めない
    doneOnEnter = !!(step.done && step.done());
    checkDone();
  }

  // 操作してもらう段階で、条件を満たしたら少し待って自動で次へ。
  function checkDone() {
    if (!active) return;
    const step = STEPS[index];
    if (!step.done || !step.done()) return;
    const hintEl = root.querySelector('#tourHint');
    hintEl.textContent = 'できました。';
    hintEl.hidden = false;
    hintEl.classList.add('is-done');
    if (doneOnEnter) return;
    clearTimeout(advanceTimer);
    const at = index;
    advanceTimer = setTimeout(() => { if (active && index === at) next(); }, 900);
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
