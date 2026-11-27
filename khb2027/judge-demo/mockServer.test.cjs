const assert = require('node:assert/strict');
const test = require('node:test');
const { createServer, boutLabel, STORAGE_KEY } = require('./mockServer.js');

function memoryStorage() {
  const data = {};
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    data,
  };
}

const score = { red: { work: '8', app: '2' }, white: { work: '7', app: '0' } };

test('対戦名は本番の getBoutLabel と同じ', () => {
  assert.deepEqual([1, 2, 3, 4].map((e) => boutLabel(e, 3)), ['先鋒戦', '中堅戦', '大将戦', '第4対戦']);
  assert.deepEqual([1, 5].map((e) => boutLabel(e, 5)), ['先鋒戦', '大将戦']);
});

test('3対戦を E1 → E5 → E6 で進み、最後の確定で試合終了', () => {
  const s = createServer();
  const events = [];
  s.subscribe((e) => events.push(e));

  assert.equal(s.phase(), 'revealing');
  assert.equal(s.info().bout.label, '先鋒戦');
  assert.deepEqual(s.revealedHaiku().reveal, { red: null, white: null });

  for (let epoch = 1; epoch <= 3; epoch++) {
    assert.equal(s.info().epoch, epoch);
    s.reveal('red');
    assert.equal(s.phase(), 'revealing');
    s.reveal('white');
    assert.equal(s.phase(), 'scoring');
    assert.ok(s.revealedHaiku().reveal.red);

    assert.equal(s.confirm(), false, '提出前は確定できない');
    assert.equal(s.submit(score).ok, true);
    assert.equal(s.phase(), 'submitted');
    assert.equal(s.info().submission.revision, 1);

    assert.equal(s.confirm(), true);
    assert.equal(s.info().accepting, false);
    if (epoch < 3) {
      assert.equal(s.phase(), 'confirmed');
      assert.equal(s.advance(), true);
      assert.deepEqual(s.revealedHaiku().reveal, { red: null, white: null }, '次の対戦では披講待ちに戻る');
      assert.equal(s.info().submission, null);
    }
  }

  assert.equal(s.phase(), 'complete');
  assert.equal(s.info().match_complete, true);
  assert.equal(s.advance(), false);
  assert.deepEqual(s.getState().winners, { 1: 'red', 2: 'red', 3: 'red' });
  assert.equal(events.filter((e) => e === 'E5').length, 3);
  assert.equal(events.filter((e) => e === 'E6').length, 2);
});

test('披講の順は対戦ごとに入れ替わる（先鋒は紅から）', () => {
  const s = createServer();
  const order = [];
  s.subscribe((e) => { if (e.startsWith('REVEAL_')) order.push(e.slice(7)); });
  for (let epoch = 1; epoch <= 3; epoch++) {
    assert.equal(s.revealedHaiku().reveal.red, null, '対戦の最初は披講待ち');
    s.revealNext();
    s.revealNext();
    assert.equal(s.revealNext(), false, '2句とも済んだら何もしない');
    s.submit(score);
    s.confirm();
    s.advance();
  }
  assert.deepEqual(order, ['RED', 'WHITE', 'WHITE', 'RED', 'RED', 'WHITE']);
  assert.equal(s.nextRevealSide(), null, '試合終了後は披講しない');
});

test('修正送信で revision が増え、確定後の送信は受け付けない', () => {
  const s = createServer();
  s.submit(score);
  const r = s.submit({ red: { work: '6', app: '0' }, white: { work: '7', app: '1' } });
  assert.deepEqual(r, { ok: true, revision: 2 });
  assert.deepEqual(s.info().submission, { red: { work: 6, app: 0 }, white: { work: 7, app: 1 }, revision: 2 });

  s.confirm();
  assert.deepEqual(s.submit(score), { ok: false, error: '現在は受付停止中です' });
});

test('不正な採点は保存しない', () => {
  const s = createServer();
  const r = s.submit({ red: { work: '8', app: '0' }, white: { work: '7', app: '0' } });
  assert.equal(r.ok, false);
  assert.equal(s.info().submission, null);
  assert.equal(s.getState().e3, false);
});

test('保存先があれば状態を引き継ぎ、壊れた値なら最初から', () => {
  const storage = memoryStorage();
  const a = createServer({ storage });
  a.reveal('red');
  a.submit(score);
  const b = createServer({ storage });
  assert.equal(b.info().submission.revision, 1);
  assert.ok(b.revealedHaiku().reveal.red);

  b.reset();
  assert.equal(createServer({ storage }).info().submission, null);

  storage.setItem(STORAGE_KEY, '{壊れた');
  assert.equal(createServer({ storage }).info().epoch, 1);
});
