const assert = require('node:assert/strict');
const test = require('node:test');
const S = require('./scoring.js');

test('合計点の高い方に旗、同点なら作品点の高い方', () => {
  assert.equal(S.decideFlag({ work: '8', app: '0' }, { work: '7', app: '0' }), 'red');
  assert.equal(S.decideFlag({ work: '7', app: '0' }, { work: '7', app: '2' }), 'white');
  // 合計 9 対 9、作品点 9 対 7 → 紅
  assert.equal(S.decideFlag({ work: '9', app: '0' }, { work: '7', app: '2' }), 'red');
  // 合計も作品点も同じ → 旗なし
  assert.equal(S.decideFlag({ work: '7', app: '' }, { work: '7', app: '' }), null);
  assert.equal(S.decideFlag({ work: '', app: '' }, { work: '', app: '' }), null);
});

test('鑑賞点は片方だけ。つけた側の反対は 0 で固定', () => {
  assert.deepEqual(S.appExclusion('2', '', 'red'), {
    red: { value: '2', disabled: false },
    white: { value: '0', disabled: true },
  });
  assert.deepEqual(S.appExclusion('0', '1', 'white'), {
    red: { value: '0', disabled: true },
    white: { value: '1', disabled: false },
  });
  // 0 に戻すと両方とも選べる
  assert.deepEqual(S.appExclusion('0', '0', 'red'), {
    red: { value: '0', disabled: false },
    white: { value: '0', disabled: false },
  });
  // 操作した側が分からないときは値から判断（紅を優先）
  assert.equal(S.appExclusion('1', '', undefined).white.disabled, true);
  assert.equal(S.appExclusion('', '2', undefined).red.disabled, true);
});

test('送信前の検証', () => {
  assert.equal(S.validate({ work: '', app: '2' }, { work: '5', app: '0' }), '作品点を両チームとも選択してください。');
  assert.equal(S.validate({ work: '8', app: '0' }, { work: '5', app: '0' }), '鑑賞点はいずれかのチームに1点または2点を入れてください。');
  assert.equal(S.validate({ work: '8', app: '' }, { work: '5', app: '' }), '鑑賞点はいずれかのチームに1点または2点を入れてください。');
  assert.equal(S.validate({ work: '8', app: '1' }, { work: '5', app: '0' }), null);
});
