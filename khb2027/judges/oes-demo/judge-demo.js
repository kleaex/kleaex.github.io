// 審査員画面の動き。本番 khb_onlinesheet js/judge.js（branch feat/kuawase-sync）の
// 画面の流れをそのまま移し、通信先だけを練習用のサーバー役（mockServer.js）に差し替えている。
// 本番の Realtime 購読の代わりに、サーバー役の変更通知で画面を更新する。
(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const Scoring = window.KHBScoring;
  const server = window.KHBDemo.server;
  const FLAG_SYMBOL = '◆';
  const HAIKU_WAITING_TEXT = '披講待ち';
  const stripBr = (value) => String(value ?? '').replace(/<br\s*\/?\s*>/gi, '　');
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const sides = {
    red: {
      works: $('.works[data-side="red"]'),
      app: $('.app[data-side="red"]'),
      total: $('.total[data-side="red"]'),
      flag: $('.flag[data-side="red"]'),
    },
    white: {
      works: $('.works[data-side="white"]'),
      app: $('.app[data-side="white"]'),
      total: $('.total[data-side="white"]'),
      flag: $('.flag[data-side="white"]'),
    },
  };

  const values = (side) => ({ work: sides[side].works.value, app: sides[side].app.value });

  function updateTotals() {
    ['red', 'white'].forEach((side) => {
      sides[side].total.textContent = String(Scoring.total(values(side)));
    });
    const winner = Scoring.decideFlag(values('red'), values('white'));
    sides.red.flag.textContent = winner === 'red' ? FLAG_SYMBOL : '';
    sides.white.flag.textContent = winner === 'white' ? FLAG_SYMBOL : '';
  }

  function enforceAppExclusion(changedSide) {
    const r = sides.red.app;
    const w = sides.white.app;
    const next = Scoring.appExclusion(r.value, w.value, changedSide);
    r.value = next.red.value;
    w.value = next.white.value;
    r.disabled = next.red.disabled;
    w.disabled = next.white.disabled;
  }

  const submitBtn = $('#submitBtn');
  const result = $('#result');
  const haikuCells = $$('.haiku-cell');
  const haikuRedText = $('#haiku-red-text');
  const haikuWhiteText = $('#haiku-white-text');

  let initialSent = false;
  let inEdit = true;
  let editCount = 0;
  let isSubmitting = false;
  let prevBtnLabel = '';
  let currentMatchId = null;
  let currentEpoch = null;
  let hasLoadedSubmission = false;
  let currentMatchComplete = false;
  let currentClosed = false; // 受付停止中または試合終了

  function setInputsEditable(editable) {
    $$('.ipt').forEach((i) => { i.disabled = !editable; });
    document.body.classList.toggle('inputs-locked', !editable);
    if (editable) enforceAppExclusion();
  }

  function setResult(msg, ok) {
    result.textContent = msg;
    result.classList.toggle('ok', ok === true);
    result.classList.toggle('ng', ok === false);
  }

  function beginLoading(label) {
    prevBtnLabel = submitBtn.textContent;
    submitBtn.textContent = label || '送信中…';
    submitBtn.disabled = true;
    submitBtn.setAttribute('aria-busy', 'true');
  }

  function endLoading() {
    submitBtn.disabled = currentClosed;
    submitBtn.removeAttribute('aria-busy');
    submitBtn.textContent = prevBtnLabel || '送信';
  }

  function resetForNewContext() {
    $$('.ipt').forEach((el) => { el.disabled = false; el.value = ''; });
    document.body.classList.remove('inputs-locked');
    initialSent = false;
    inEdit = true;
    window.KHBDemo.setEditing(false); // 新しい対戦の未送信状態は「修正中」ではない
    editCount = 0;
    hasLoadedSubmission = false;
    currentMatchComplete = false;
    submitBtn.textContent = '送信';
    setResult('', null);
    enforceAppExclusion();
    updateTotals();
  }

  function applySubmissionFromServer(submission) {
    if (!submission || !submission.red || !submission.white) return;
    const toInputValue = (n) => (typeof n === 'number' && Number.isFinite(n)) ? String(n) : '';
    sides.red.works.value = toInputValue(submission.red.work);
    sides.red.app.value = toInputValue(submission.red.app);
    sides.white.works.value = toInputValue(submission.white.work);
    sides.white.app.value = toInputValue(submission.white.app);
    updateTotals();

    initialSent = true;
    inEdit = false;
    editCount = Math.max(0, (submission.revision || 1) - 1);
    setInputsEditable(false);
    submitBtn.textContent = '修正する';
    const revMessage = editCount > 0 ? `（サーバ上では修正送信が ${editCount} 回行われています）` : '';
    setResult(`前回送信済みの内容を読み込みました${revMessage}`, true);
  }

  function applyRevealedHaiku(data) {
    if (!data || data.integrated !== true) {
      haikuCells.forEach((cell) => { cell.hidden = true; });
      return;
    }
    const reveal = data.reveal || {};
    haikuCells.forEach((cell) => { cell.hidden = false; });
    const show = (el, text) => {
      const revealed = typeof text === 'string' && text !== '';
      el.textContent = revealed ? stripBr(text) : HAIKU_WAITING_TEXT;
      el.classList.toggle('is-waiting', !revealed);
    };
    show(haikuRedText, reveal.red);
    show(haikuWhiteText, reveal.white);
  }

  function loadMatchInfo() {
    const data = server.info();
    const match = data.match;
    const epoch = data.epoch;
    const bout = data.bout;

    if (currentMatchId !== null && currentMatchId !== match.id) {
      resetForNewContext();
    }
    if (currentEpoch !== null && currentEpoch !== epoch) {
      resetForNewContext();
    }
    currentMatchId = match.id;
    currentEpoch = epoch;

    applyRevealedHaiku(server.revealedHaiku());

    const parts = [stripBr(match.name), bout.label];
    $('#match-label').textContent = parts.join(' ／ ');
    $('.judge').textContent = `審査員名：${data.judge_name} 先生`;

    const statusEl = $('#match-status');
    if (data.match_complete) statusEl.textContent = '試合終了（講評中）';
    else if (data.accepting === false) statusEl.textContent = '現在は受付停止中です';
    else statusEl.textContent = '';
    currentMatchComplete = data.match_complete;

    $('#grid-match-title').textContent = stripBr(match.name);
    const boutTitleCell = $('#bout-title');
    boutTitleCell.textContent = bout.label;
    $('#team-red-name').textContent = stripBr(match.red_team_name);
    $('#team-white-name').textContent = stripBr(match.white_team_name);

    $('#match-header').textContent = '［技術情報］' + [
      `試合: ${stripBr(match.name)} (match_code=${match.code})`,
      `対戦: ${bout.label} (epoch=${epoch})`,
      `タイムライン: ${match.timeline} (timeline=${match.timeline})`,
    ].join(' ／ ');

    if (data.submission && !hasLoadedSubmission) {
      applySubmissionFromServer(data.submission);
      hasLoadedSubmission = true;
    }
    // 確定後（受付停止中・試合終了）は修正できないようにする。
    // 本番 judge.js は試合終了時だけボタンを止めており、受付停止中は「修正する」を押せるが
    // 送り直すとサーバーが not accepting で拒否する。練習ページでは押せないようにしている。
    currentClosed = !!currentMatchComplete || data.accepting === false;
    if (currentClosed && initialSent && inEdit) {
      // 修正の途中で確定された場合は、送信済みの内容に戻して閉じる
      inEdit = false;
      window.KHBDemo.setEditing(false);
      hasLoadedSubmission = false;
      applySubmissionFromServer(data.submission);
      hasLoadedSubmission = true;
    }
    if (currentClosed) setInputsEditable(false);
    if (!isSubmitting) submitBtn.disabled = currentClosed;
  }

  async function sendToServer() {
    const red = values('red');
    const white = values('white');
    const problem = Scoring.validate(red, white);
    if (problem) {
      setResult(problem, false);
      return false;
    }
    await wait(400); // 本番の通信に近い待ち時間
    // サーバー役の変更通知は submit の中で同期的に届く。
    // 自分の送信内容を「前回送信済み」として読み直さないよう、先に印を付けておく。
    const loadedBefore = hasLoadedSubmission;
    hasLoadedSubmission = true;
    const res = server.submit({ red, white });
    if (!res.ok) {
      hasLoadedSubmission = loadedBefore;
      setResult(`送信失敗: ${res.error}`, false);
      return false;
    }
    return true;
  }

  submitBtn.addEventListener('click', async () => {
    if (isSubmitting || currentClosed) return;

    if (!initialSent) {
      isSubmitting = true;
      beginLoading('送信中…');
      const ok = await sendToServer();
      endLoading();
      isSubmitting = false;
      if (!ok) return;
      initialSent = true;
      inEdit = false;
      editCount = 0;
      setInputsEditable(false);
      submitBtn.textContent = '修正する';
      setResult('送信成功', true);
      return;
    }

    if (!inEdit) {
      inEdit = true;
      window.KHBDemo.setEditing(true); // 修正中は司会席役の確認を待たせる
      setInputsEditable(true);
      submitBtn.textContent = '修正を送信する';
      setResult('点数を修正して「修正を送信する」を押してください。', null);
      return;
    }

    isSubmitting = true;
    beginLoading('修正送信中…');
    const ok = await sendToServer();
    endLoading();
    isSubmitting = false;
    if (!ok) return;
    inEdit = false;
    window.KHBDemo.setEditing(false);
    editCount++;
    setInputsEditable(false);
    submitBtn.textContent = '修正する';
    setResult(`修正送信しました（修正回数: ${editCount}回）`, true);
  });

  function onValueChange(e) {
    const t = e.target;
    if (!t.classList.contains('ipt')) return;
    if (t.classList.contains('app')) enforceAppExclusion(t.getAttribute('data-side'));
    updateTotals();
  }

  $$('.ipt').forEach((el) => el.addEventListener('change', onValueChange));

  enforceAppExclusion();
  updateTotals();
  loadMatchInfo();
  server.subscribe(() => loadMatchInfo());
})();
