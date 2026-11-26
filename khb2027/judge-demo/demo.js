// 練習用の運営役。サーバー役を作り、本番で運営が行う操作
// （披講の反映・E5 確定・E6 次の対戦へ）を自動または手動で再現する。
(function () {
  'use strict';

  const TUTORIAL_REQUEST_KEY = 'khbJudgeDemo.tutorialRequested';
  const server = window.KHBMockServer.createServer({ storage: window.sessionStorage });

  // 自動進行の待ち時間（ミリ秒）
  const DELAY = {
    reveal: 3000,   // 対戦開始から紅の披講、紅から白の披講まで
    confirm: 10000, // 送信から確定まで（この間は修正できる）
    advance: 6000,  // 確定から次の対戦まで（本番では得点の読み上げ中）
  };

  const $ = (sel) => document.querySelector(sel);
  const panel = $('#demoPanel');
  const autoToggle = $('#autoToggle');
  const nextEl = $('#demoNext');
  const toastEl = $('#demoToast');

  const pauses = new Set();
  let timer = null;
  let ticker = null;
  let toastTimer = null;

  function toast(message) {
    if (pauses.has('tutorial')) return; // 説明の吹き出しと重ねない
    toastEl.textContent = message;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4500);
  }

  function setNext(text) {
    nextEl.textContent = text;
  }

  function clearTimers() {
    clearTimeout(timer);
    clearInterval(ticker);
    timer = null;
    ticker = null;
  }

  // 待ち時間つきで次の操作を予約し、残り秒数を表示する。
  function plan(ms, label, action) {
    const until = Date.now() + ms;
    const render = () => {
      const sec = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setNext(`次の動き：${sec}秒後に「${label}」`);
    };
    render();
    ticker = setInterval(render, 250);
    timer = setTimeout(() => { clearTimers(); action(); }, ms);
  }

  function schedule() {
    clearTimers();
    updateButtons();
    const phase = server.phase();
    const st = server.getState();

    if (phase === 'complete') {
      setNext('練習試合は終わりました。「最初からやり直す」で、もう一度練習できます。');
      return;
    }
    if (pauses.size > 0) {
      setNext('使い方の説明中は、自動進行を止めています。');
      return;
    }
    if (!autoToggle.checked) {
      setNext('自動進行は止まっています。下のボタンで運営の操作を進めてください。');
      return;
    }
    if (phase === 'revealing') {
      const side = st.reveal.red ? 'white' : 'red';
      plan(DELAY.reveal, side === 'red' ? '紅の句を披講' : '白の句を披講', () => server.reveal(side));
    } else if (phase === 'scoring') {
      setNext('審査員の送信を待っています。');
    } else if (phase === 'submitted') {
      plan(DELAY.confirm, '採点を確定', () => server.confirm());
    } else if (phase === 'confirmed') {
      plan(DELAY.advance, '次の対戦へ', () => server.advance());
    }
  }

  function updateButtons() {
    const st = server.getState();
    const enable = {
      'reveal-red': !st.matchComplete && !st.reveal.red,
      'reveal-white': !st.matchComplete && !st.reveal.white,
      confirm: st.accepting && st.e3,
      advance: !st.accepting && !st.matchComplete,
      restart: true,
    };
    panel.querySelectorAll('[data-action]').forEach((btn) => {
      btn.disabled = !enable[btn.dataset.action];
    });
  }

  function hasProgress() {
    const st = server.getState();
    return st.epoch > 1 || st.reveal.red || st.reveal.white || Object.keys(st.submissions).length > 0;
  }

  // 練習試合を最初に戻す。画面の状態も揃えるため読み込み直す。
  function restart(withTutorial) {
    if (withTutorial) sessionStorage.setItem(TUTORIAL_REQUEST_KEY, '1');
    server.reset();
    location.reload();
  }

  const MESSAGES = {
    REVEAL_RED: '（練習）紅の句が披講されました。',
    REVEAL_WHITE: '（練習）白の句が披講されました。',
    E5: '（練習）運営が採点を確定しました。受付停止中になります。',
    E6: '（練習）運営が次の対戦へ進めました。入力欄は空に戻ります。',
  };

  server.subscribe((event, st) => {
    if (event === 'E5' && st.matchComplete) toast('（練習）すべての対戦が確定し、試合終了（講評中）になりました。');
    else if (MESSAGES[event]) toast(MESSAGES[event]);
    schedule();
  });

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'reveal-red') server.reveal('red');
    else if (action === 'reveal-white') server.reveal('white');
    else if (action === 'confirm') server.confirm();
    else if (action === 'advance') server.advance();
    else if (action === 'restart') {
      if (window.confirm('練習試合を最初からやり直します。よろしいですか？')) restart(false);
    }
  });

  autoToggle.addEventListener('change', schedule);

  window.KHBDemo = {
    server,
    pause(reason) { pauses.add(reason); schedule(); },
    resume(reason) { pauses.delete(reason); schedule(); },
    hasProgress,
    restart,
    takeTutorialRequest() {
      const requested = sessionStorage.getItem(TUTORIAL_REQUEST_KEY) === '1';
      sessionStorage.removeItem(TUTORIAL_REQUEST_KEY);
      return requested;
    },
  };

  schedule();
})();
