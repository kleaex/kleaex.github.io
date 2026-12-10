const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

function setup() {
  const state = { locked: false, files: [] };
  const context = vm.createContext({ console: { log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    LockService: { getScriptLock: () => ({ waitLock() { state.locked = true; }, releaseLock() { state.locked = false; } }) },
    Utilities: { formatDate: () => '20261210-120000', newBlob: (content, type, name) => ({ content, type, name }) },
    DriveApp: { createFile(blob) { assert.equal(state.locked, false); state.files.push(blob); return { getUrl: () => 'private-file-url' }; } },
  });
  for (const name of ['khb2027_webapp.gs', 'khb2027_submission_list.gs']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, name), 'utf8'), context);
  }
  const headers = vm.runInContext('Array.from(SUBMISSION_HEADERS)', context);
  const submissions = ['乙チーム', '甲チーム'].map(teamName => {
    const item = { teamName, email: 'private@example.com', identityHash: 'private-identity', specialNote: 'private-note' };
    for (let round = 1; round <= 5; round++) {
      for (const slot of round === 5 ? [1, 2, 3, 4, 5] : [1, 3, 5]) {
        item[`k${round}_${slot}`] = `句${round}-${slot}`;
        item[`k${round}_${6 - slot}_author`] = `作者${slot}`;
      }
    }
    return item;
  });
  state.values = [headers, ...submissions.map(s => headers.map(h => s[h] || ''))];
  context.getSheet = name => {
    assert.equal(name, '投句'); assert.equal(state.locked, true);
    return { getDataRange: () => ({ getValues: () => state.values }) };
  };
  context.fetchPublishedTopics = () => {
    assert.equal(state.locked, false);
    return { league: ['「鼬」　（冬・動物）', '「柊挿す」　（冬・行事）', '「生」　（字題）'], semifinal: '「冬の霧」　（冬・地理）', final: '「賀状」　（新年・生活）' };
  };
  return { state, context };
}

test('書き出しはチームの行順と先鋒順を保ち、作者の逆順IDを変換して個人連絡先を含めない', () => {
  const { state, context } = setup();
  assert.equal(context.exportSubmissionListData(), 'private-file-url');
  const data = JSON.parse(state.files[0].content);
  assert.equal(data.teamCount, 2);
  assert.deepEqual(data.rounds.map(r => r.poems.length), [6, 6, 6, 6, 10]);
  assert.deepEqual(data.rounds[0].poems.map(p => p.team), ['乙チーム', '乙チーム', '乙チーム', '甲チーム', '甲チーム', '甲チーム']);
  assert.deepEqual(data.rounds[0].poems.slice(0, 3).map(p => [p.position, p.author]), [['先鋒', '作者1'], ['中堅', '作者3'], ['大将', '作者5']]);
  assert.deepEqual(data.rounds[4].poems.slice(0, 5).map(p => p.position), ['先鋒', '次鋒', '中堅', '副将', '大将']);
  assert.equal(data.rounds[0].title, '鼬');
  assert.ok(!state.files[0].content.includes('private-'));
  assert.ok(!state.files[0].content.includes('private@example.com'));
});

test('旧列構成・空データ・作者不足ならファイルを作らずロックを解放する', () => {
  for (const problem of ['headers', 'empty', 'author']) {
    const { state, context } = setup();
    if (problem === 'headers') state.values[0] = ['teamName'];
    if (problem === 'empty') state.values = [state.values[0]];
    if (problem === 'author') state.values[1][state.values[0].indexOf('k1_5_author')] = '';
    assert.throws(() => context.exportSubmissionListData());
    assert.equal(state.files.length, 0);
    assert.equal(state.locked, false);
  }
});
