// 採点の判定（DOM に依存しない純粋関数）。
// 本番 khb_onlinesheet js/judge.js の判定と同じ結果になるように書いている。
(function (global) {
  'use strict';

  function toPoint(value) {
    if (value === '' || value === null || value === undefined) return 0;
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function total(side) {
    return toPoint(side && side.work) + toPoint(side && side.app);
  }

  // 合計点の高い方。同点なら作品点の高い方。それも同じなら null（旗なし）。
  function decideFlag(red, white) {
    const r = total(red);
    const w = total(white);
    if (r > w) return 'red';
    if (w > r) return 'white';
    const rWork = toPoint(red && red.work);
    const wWork = toPoint(white && white.work);
    if (rWork > wWork) return 'red';
    if (wWork > rWork) return 'white';
    return null;
  }

  // 鑑賞点は片方のチームにだけ付けられる。片方に 1 か 2 を付けると、もう片方は 0 で固定する。
  // changedSide は直前に操作した側（'red' | 'white'）。省略時は値から判断する。
  // 戻り値: { red: {value, disabled}, white: {value, disabled} }
  function appExclusion(redApp, whiteApp, changedSide) {
    const hasPoint = (v) => String(v) === '1' || String(v) === '2';
    const result = {
      red: { value: redApp, disabled: false },
      white: { value: whiteApp, disabled: false },
    };
    const redHas = hasPoint(redApp);
    const whiteHas = hasPoint(whiteApp);
    const prefer = changedSide || (redHas ? 'red' : (whiteHas ? 'white' : null));
    if (prefer === 'red' && redHas) {
      result.white = { value: '0', disabled: true };
    } else if (prefer === 'white' && whiteHas) {
      result.red = { value: '0', disabled: true };
    }
    return result;
  }

  // 送信前の検証。問題がなければ null、あればその理由の文を返す。
  function validate(red, white) {
    const selected = (v) => v !== '' && v !== null && v !== undefined;
    if (!selected(red && red.work) || !selected(white && white.work)) {
      return '作品点を両チームとも選択してください。';
    }
    if (toPoint(red.app) === 0 && toPoint(white.app) === 0) {
      return '鑑賞点はいずれかのチームに1点または2点を入れてください。';
    }
    return null;
  }

  const api = { toPoint, total, decideFlag, appExclusion, validate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.KHBScoring = api;
})(typeof window !== 'undefined' ? window : globalThis);
