// 練習用の司会席役。サーバー役を作り、本番で司会席が行う操作
// （披講の反映・E5 確定・E6 次の対戦へ）を自動で再現する。
// 進行に合わせて、司会の台詞を通知で順に表示する。
(function () {
  'use strict';

  const SIDE_NAME = { red: '紅', white: '白' };

  const TUTORIAL_REQUEST_KEY = 'khbJudgeDemo.tutorialRequested';
  const server = window.KHBMockServer.createServer({ storage: window.sessionStorage });

  // 自動進行の待ち時間（ミリ秒）
  const TOAST_MS = 4200;
  const TOAST_GAP = 250;
  const DELAY = {
    reveal: 3500,   // 読み上げの案内が出てから句が表示されるまで
    debate: 5000,   // 2句がそろってから「そこまで！」まで（本番では鑑賞・質疑応答）
    ask: 3000,      // 送信・修正の送信の完了から「先生方よろしいでしょうか」まで（修正中は数えない）
    askAfterTutorial: 2000, // 送信済みのまま使い方の説明を閉じてから「先生方よろしいでしょうか」まで
    judge: TOAST_MS + TOAST_GAP, // 「よろしいでしょうか」を出し終えてから確定（「判定！」と同時）
    advance: 6000,  // 確定から次の対戦まで（本番では得点の読み上げ中）
  };

  // 司会の台詞
  const LINES = {
    start: (bout) => `（司会）${bout}に参ります。`,
    next: (bout) => `（司会）ありがとうございました。${bout}に参ります。紅白攻守の順番が入れ替わります。`,
    read: (first, side) => `（司会）${first ? 'まず' : '続いて'}、${SIDE_NAME[side]}チーム代表の方、ご起立のうえ、二度俳句を読み上げてください。`,
    debate: '（試合中）鑑賞・質疑応答が行われています。',
    call: '（司会）そこまで！　先生方の評価シートを回収します。作品点、鑑賞点をご入力ください。',
    ask: '（司会）先生方よろしいでしょうか。',
    judge: '（司会）……それでは参ります。判定！',
  };

  const $ = (sel) => document.querySelector(sel);
  const toastEl = $('#demoToast');
  const endEl = $('#demoEnd');

  const pauses = new Set();
  let editing = false; // 審査員画面で「修正する」を押して、まだ送り直していない
  const announced = new Set(); // 対戦ごとに一度だけ出す台詞の記録
  let timer = null;

  // 通知は順番待ちで 1 つずつ表示する。戻り値は表示が始まる時刻。
  const toastQueue = [];
  let toastBusyUntil = 0;
  let toastTimer = null;

  function toast(message) {
    if (pauses.has('tutorial')) return Date.now(); // 説明の吹き出しと重ねない
    const startAt = Math.max(Date.now(), toastBusyUntil);
    toastBusyUntil = startAt + TOAST_MS + TOAST_GAP;
    toastQueue.push({ message, startAt });
    pumpToasts();
    return startAt;
  }

  function pumpToasts() {
    clearTimeout(toastTimer);
    const now = Date.now();
    while (toastQueue.length && toastQueue[0].startAt + TOAST_MS <= now) toastQueue.shift();
    const head = toastQueue[0];
    if (!head) {
      toastEl.hidden = true;
      return;
    }
    if (head.startAt <= now) {
      if (toastEl.textContent !== head.message || toastEl.hidden) {
        toastEl.textContent = head.message;
        toastEl.hidden = false;
      }
      toastTimer = setTimeout(pumpToasts, head.startAt + TOAST_MS - now);
    } else {
      toastEl.hidden = true;
      toastTimer = setTimeout(pumpToasts, head.startAt - now);
    }
  }

  function clearToasts() {
    toastQueue.length = 0;
    toastBusyUntil = 0;
    pumpToasts();
  }

  // 一度だけ出す台詞。同じ対戦で再び予約し直しても繰り返さない。
  function once(key, message) {
    const k = `${server.getState().epoch}:${key}`;
    if (announced.has(k)) return null;
    announced.add(k);
    return toast(message);
  }

  function plan(ms, action) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; action(); }, ms);
  }

  // 台詞の表示が始まってから ms 後までの待ち時間
  const afterLine = (startAt, ms) => Math.max(0, (startAt || Date.now()) - Date.now()) + ms;

  function boutName() {
    return server.info().bout.label;
  }

  function showEnd() {
    endEl.hidden = false;
    endEl.querySelector('button').focus();
  }

  function schedule(opts = {}) {
    clearTimeout(timer);
    timer = null;
    const phase = server.phase();
    const st = server.getState();

    if (phase === 'complete') {
      // 「判定！」を出し終えてから、終わりの案内を出す
      if (pauses.size === 0) plan(Math.max(0, toastBusyUntil - Date.now()), showEnd);
      return;
    }
    if (pauses.size > 0) return;

    if (phase === 'revealing') {
      if (st.epoch === 1 && !st.reveal.red && !st.reveal.white) once('start', LINES.start(boutName()));
      const side = server.nextRevealSide();
      const first = !st.reveal.red && !st.reveal.white;
      const shownAt = once(`read-${side}`, LINES.read(first, side));
      plan(afterLine(shownAt, DELAY.reveal), () => server.revealNext());
    } else if (phase === 'scoring') {
      if (announced.has(`${st.epoch}:call`)) return; // 先生方の送信を待つ
      const shownAt = once('debate', LINES.debate);
      plan(afterLine(shownAt, DELAY.debate), () => {
        once('call', LINES.call);
        schedule();
      });
    } else if (phase === 'submitted') {
      // 修正中（「修正する」を押して、まだ送り直していない間）は確認を待つ。
      // 送信・修正の送信が終わった時点から数え直す。
      if (editing) return;
      plan(opts.afterTutorial ? DELAY.askAfterTutorial : DELAY.ask, () => {
        const shownAt = toast(LINES.ask);
        plan(afterLine(shownAt, DELAY.judge), () => server.confirm());
      });
    } else if (phase === 'confirmed') {
      plan(DELAY.advance, () => server.advance());
    }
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

  server.subscribe((event, st) => {
    if (event === 'E5') toast(LINES.judge);
    else if (event === 'E6') {
      announced.add(`${st.epoch}:start`);
      toast(LINES.next(boutName()));
    }
    schedule();
  });

  endEl.querySelector('[data-action="restart"]').addEventListener('click', () => restart(false));

  window.KHBDemo = {
    server,
    pause(reason) {
      pauses.add(reason);
      if (reason === 'tutorial') {
        // 説明の前に予約した台詞は出ていないので、記録ごと消して説明後に出し直す
        clearToasts();
        announced.clear();
      }
      schedule();
    },
    resume(reason) {
      pauses.delete(reason);
      schedule({ afterTutorial: reason === 'tutorial' });
    },
    setEditing(value) {
      if (editing === !!value) return;
      editing = !!value;
      schedule();
    },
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
