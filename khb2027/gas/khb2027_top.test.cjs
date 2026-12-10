const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const source = fs.readFileSync(path.join(__dirname, 'khb2027_webapp.gs'), 'utf8');
const topics = { league: ['「春」　（はる）', '「夏」　（なつ）', '「秋」　（あき）'], semifinal: '「雪」　（ゆき）', final: '「冬」　（ふゆ）' };
const plain = value => JSON.parse(JSON.stringify(value));

function setup() {
  const state = { locked: false, writes: [], flushes: 0, rows: 2, columns: 26, firstSheetName: 'シート1' };
  const context = vm.createContext({
    console: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    SpreadsheetApp: { flush() { assert.equal(state.locked, true); state.flushes++; } },
    LockService: { getScriptLock: () => ({
      waitLock() { assert.equal(state.locked, false); state.locked = true; },
      releaseLock() { state.locked = false; },
    }) },
  });
  vm.runInContext(source, context);
  const headers = vm.runInContext('Array.from(SUBMISSION_HEADERS)', context);
  state.values = [headers];
  const target = {
    getName: () => state.firstSheetName,
    getLastRow: () => state.lastRow || 0,
    getMaxRows: () => state.rows,
    getMaxColumns: () => state.columns,
    insertColumnsAfter(after, count) { assert.equal(after, state.columns); state.columns += count; },
    insertRowsAfter(after, count) { assert.equal(after, state.rows); state.rows += count; },
    getRange(row, col, height, width) {
      assert.deepEqual([row, col, width], [1, 1, 52]);
      return { setValues(rows) {
        assert.equal(state.locked, true);
        assert.equal(height, rows.length);
        assert.ok(rows.every(row => row.length === width));
        state.writes.push(plain(rows));
        state.lastRow = rows.findLastIndex(row => row.some(value => value !== '')) + 1;
      } };
    },
  };
  const spreadsheet = {
    // 後ろにtopというシートがあっても、先頭だけを使う。
    getSheets: () => [target, { getName: () => 'top' }],
  };
  context.getSheet = (name) => {
    assert.equal(name, '投句');
    return { getDataRange: () => ({ getValues: () => state.values }), getParent: () => spreadsheet };
  };
  context.fetchPublishedTopics = () => { assert.equal(state.locked, false); return topics; };
  const submission = { teamName: 'チーム甲' };
  for (let round = 1; round <= 5; round++) {
    for (const slot of round === 5 ? [1, 2, 3, 4, 5] : [1, 3, 5]) {
      submission[`k${round}_${slot}`] = `句${round}-${slot}`;
      submission[`k${round}_${6 - slot}_author`] = `作者${round}-${slot}`;
    }
  }
  const setSubmissions = submissions => { state.values = [headers, ...submissions.map(s => headers.map(h => s[h] ?? ''))]; };
  return { context, state, submission, setSubmissions };
}

test('見本のA:AZ配置、5兼題、全17句と作者、3人制の空欄を正しく出力する', () => {
  const s = setup();
  s.setSubmissions([s.submission]);
  assert.equal(s.context.rebuildTopSheet().teamCount, 1);
  const rows = s.state.writes[0];
  assert.deepEqual(rows[0].slice(0, 6), ['大会名', '関西俳句バトル2027', 'チーム数', 1, '兼題数', 5]);
  assert.deepEqual([7, 9, 11, 13, 15].map(col => rows[0][col]), [...topics.league, topics.semifinal, topics.final]);
  assert.deepEqual(rows[2].slice(0, 2), [1, 'チーム甲']);
  for (let round = 1; round <= 5; round++) {
    for (let slot = 1; slot <= 5; slot++) {
      const col = 2 + (round - 1) * 10 + (slot - 1) * 2;
      const active = round === 5 || [1, 3, 5].includes(slot);
      assert.deepEqual(rows[2].slice(col, col + 2), active ? [`句${round}-${slot}`, `作者${round}-${slot}`] : ['', '']);
    }
  }
  assert.equal(rows[1][2], '兼題1-先鋒');
  assert.equal(rows[1][51], '5-大将 作者');
  assert.equal(s.state.columns, 52);
  assert.equal(s.state.rows, 3);
  assert.equal(s.state.locked, false);
});

test('再実行で重複せず改訂を反映し、件数減少時の残り行も消す', () => {
  const s = setup();
  s.setSubmissions([s.submission, { ...s.submission, teamName: 'チーム乙' }]);
  s.context.rebuildTopSheet();
  s.setSubmissions([{ ...s.submission, k1_1: '改訂した句' }]);
  s.context.rebuildTopSheet();
  const rows = s.state.writes[1];
  assert.equal(rows[0][3], 1);
  assert.equal(rows[2][2], '改訂した句');
  assert.ok(rows[3].every(value => value === ''));
  s.setSubmissions([]);
  s.context.rebuildTopSheet();
  assert.equal(s.state.writes[2][0][3], 0);
  assert.ok(s.state.writes[2][2].every(value => value === ''));
});

test('列構成不一致・兼題不足・チーム名欠落ではtopを書き換えずロックを解放する', () => {
  for (const problem of ['headers', 'topics', 'team']) {
    const s = setup();
    s.setSubmissions([s.submission]);
    if (problem === 'headers') s.state.values[0] = ['teamName'];
    if (problem === 'topics') s.context.fetchPublishedTopics = () => ({ ...topics, final: '' });
    if (problem === 'team') s.setSubmissions([{ ...s.submission, teamName: '' }]);
    assert.throws(() => s.context.rebuildTopSheet());
    assert.equal(s.state.writes.length, 0);
    assert.equal(s.state.locked, false);
  }
});

test('先頭シートの名前に依存せず出力し、受付データ用シートが先頭なら上書きしない', () => {
  for (const name of ['シート1', 'Sheet1', '大会表示', 'top', 'エントリー', '投句', '投句履歴', '運用ログ']) {
    const s = setup();
    s.state.firstSheetName = name;
    s.setSubmissions([s.submission]);
    if (['エントリー', '投句', '投句履歴', '運用ログ'].includes(name)) {
      assert.throws(() => s.context.rebuildTopSheet(), /一番左/);
      assert.equal(s.state.writes.length, 0);
    } else {
      assert.equal(s.context.rebuildTopSheet().teamCount, 1);
      assert.equal(s.state.writes.length, 1);
    }
    assert.equal(s.state.locked, false);
  }
});

test('数式として始まる句と先頭アポストロフィは文字列として出力する', () => {
  const s = setup();
  const rows = s.context.makeTopRows([{ ...s.submission, teamName: '=1+1', k1_1: "'句", k5_5: '=IMPORTXML("url","x")' }], topics, '大会');
  assert.equal(rows[2][1], "'=1+1");
  assert.equal(rows[2][2], "''句");
  assert.equal(rows[2][50], "'=IMPORTXML(\"url\",\"x\")");
});
