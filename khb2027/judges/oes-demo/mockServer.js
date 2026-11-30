// 練習用のサーバー役。本番 OES の judge-submit-with-token（info / 送信）と
// judge-get-revealed-haiku の応答を、ブラウザの中だけで再現する。
// 状態の流れ（本番の E1〜E6 に対応）:
//   対戦開始（受付中・披講待ち）→ 紅・白の披講 → E1 初回送信 / E2 修正 → E3 全員提出
//   → E5 確定（受付停止）→ E6 次の対戦へ … 最後の対戦の E5 で試合終了（講評中）
(function (global) {
  'use strict';

  const Scoring = (typeof module !== 'undefined' && module.exports)
    ? require('./scoring.js')
    : global.KHBScoring;

  const STORAGE_KEY = 'khbJudgeDemo.server.v1';

  const MATCH = Object.freeze({
    id: 'demo-match-1',
    code: 'DEMO-1',
    name: '練習試合',
    red_team_name: '練習高校Ａ',
    white_team_name: '練習高校Ｂ',
    num_bouts: 3,
    timeline: 1,
  });

  const VENUE = Object.freeze({ code: 'demo', name: '練習会場' });
  const JUDGE_NAME = '審査 太郎';

  // 練習試合で使う句（兼題「初暦」）。
  const HAIKU = Object.freeze({
    1: { red: '初暦真紅をもつて始まりぬ', white: '初暦大きく場所をとつてをり' },
    2: { red: '一年の未来ぶあつし初暦', white: '人の手にはや古りそめぬ初暦' },
    3: { red: '初暦数字おのおの端然と', white: 'とぢ絲のいろわかくさやはつ暦' },
  });

  // 句の作者。ページ最下部に小さく表示する（空欄の句は表示しない）。
  const HAIKU_AUTHORS = Object.freeze({
    '初暦真紅をもつて始まりぬ': '藤田湘子',
    '初暦大きく場所をとつてをり': '星野椿',
    '一年の未来ぶあつし初暦': '小川軽舟',
    '人の手にはや古りそめぬ初暦': '正岡子規',
    '初暦数字おのおの端然と': '小川軽舟',
    'とぢ絲のいろわかくさやはつ暦': '久保田万太郎',
  });

  // 本番 supabase/functions/_shared/bout.ts の getBoutLabel と同じ。
  function boutLabel(epoch, numBouts) {
    const labels = numBouts === 5
      ? ['先鋒', '次鋒', '中堅', '副将', '大将']
      : numBouts === 3 ? ['先鋒', '中堅', '大将'] : [];
    const base = labels[epoch - 1];
    return base ? `${base}戦` : `第${epoch}対戦`;
  }

  // 披講の順は対戦ごとに入れ替わる（先鋒は紅から、中堅は白から、大将は紅から）。
  function revealOrder(epoch) {
    return epoch % 2 === 1 ? ['red', 'white'] : ['white', 'red'];
  }

  function initialState() {
    return {
      epoch: 1,
      accepting: true,
      e3: false,
      matchComplete: false,
      reveal: { red: null, white: null },
      submissions: {},
      winners: {},
    };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createServer(options) {
    const storage = (options && options.storage) || null;
    const listeners = new Set();
    let state = load();

    function load() {
      if (!storage) return initialState();
      try {
        const saved = JSON.parse(storage.getItem(STORAGE_KEY) || 'null');
        if (saved && typeof saved.epoch === 'number') return Object.assign(initialState(), saved);
      } catch (_) { /* 壊れた保存値は捨てて最初から */ }
      return initialState();
    }

    function save() {
      if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function changed(event) {
      save();
      listeners.forEach((fn) => fn(event, getState()));
    }

    function getState() {
      return clone(state);
    }

    // 審査員画面から見た今の段階。運営役（自動進行）の判断に使う。
    function phase() {
      if (state.matchComplete) return 'complete';
      if (!state.accepting) return 'confirmed';
      if (!state.reveal.red || !state.reveal.white) return 'revealing';
      if (state.e3) return 'submitted';
      return 'scoring';
    }

    function info() {
      const sub = state.submissions[state.epoch] || null;
      return {
        ok: true,
        match: Object.assign({}, MATCH),
        epoch: state.epoch,
        accepting: state.accepting,
        match_complete: state.matchComplete,
        bout: { label: boutLabel(state.epoch, MATCH.num_bouts) },
        judge_name: JUDGE_NAME,
        submission: sub ? clone(sub) : null,
        venue: Object.assign({}, VENUE),
        multiple_venues: false,
      };
    }

    function revealedHaiku() {
      return { ok: true, integrated: true, reveal: clone(state.reveal) };
    }

    function submit(payload) {
      if (state.matchComplete) return { ok: false, error: '試合は終了しています' };
      if (!state.accepting) return { ok: false, error: '現在は受付停止中です' };
      const red = payload && payload.red;
      const white = payload && payload.white;
      const problem = Scoring.validate(red, white);
      if (problem) return { ok: false, error: problem };

      const prev = state.submissions[state.epoch];
      const revision = prev ? prev.revision + 1 : 1;
      const pick = (s) => ({ work: Scoring.toPoint(s.work), app: Scoring.toPoint(s.app) });
      state.submissions[state.epoch] = { red: pick(red), white: pick(white), revision };
      state.e3 = true; // 練習では審査員が 1 人なので、提出した時点で全員提出（E3）
      changed(prev ? 'E2' : 'E1');
      return { ok: true, revision };
    }

    function reveal(side) {
      if (side !== 'red' && side !== 'white') return false;
      if (state.matchComplete || state.reveal[side]) return false;
      state.reveal[side] = HAIKU[state.epoch][side];
      changed('REVEAL_' + side.toUpperCase());
      return true;
    }

    // この対戦でまだ披講されていない側のうち、披講順で先の側。全部済みなら null。
    function nextRevealSide() {
      if (state.matchComplete) return null;
      return revealOrder(state.epoch).find((side) => !state.reveal[side]) || null;
    }

    function revealNext() {
      const side = nextRevealSide();
      return side ? reveal(side) : false;
    }

    // E5: 採点を確定して受付を止める。最後の対戦なら試合終了。
    function confirm() {
      if (!state.accepting || !state.e3) return false;
      const sub = state.submissions[state.epoch];
      state.accepting = false;
      state.winners[state.epoch] = Scoring.decideFlag(sub.red, sub.white);
      if (state.epoch >= MATCH.num_bouts) state.matchComplete = true;
      changed('E5');
      return true;
    }

    // E6: 次の対戦へ。受付を再開し、句は「披講待ち」に戻る。
    function advance() {
      if (state.accepting || state.matchComplete) return false;
      state.epoch += 1;
      state.accepting = true;
      state.e3 = false;
      state.reveal = { red: null, white: null };
      changed('E6');
      return true;
    }

    function reset() {
      state = initialState();
      changed('RESET');
    }

    function subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }

    return {
      info, revealedHaiku, submit, reveal, nextRevealSide, revealNext,
      confirm, advance, reset, subscribe, phase, getState,
    };
  }

  const api = { createServer, boutLabel, revealOrder, MATCH, HAIKU, HAIKU_AUTHORS, STORAGE_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.KHBMockServer = api;
})(typeof window !== 'undefined' ? window : globalThis);
