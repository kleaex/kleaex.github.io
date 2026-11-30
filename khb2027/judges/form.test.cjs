const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');
const { sharedRules, buildOutputs } = require('./build.cjs');
const schema = sharedRules();
const server = fs.readFileSync(path.join(__dirname, 'gas/judges.gs'), 'utf8');
const ctx = vm.createContext({}); vm.runInContext(schema, ctx);
const rules = ctx.JudgeForm;
const base = () => ({ judge_name: '試験 太郎', email: 'judge@example.com', affiliation: '', profile: '試験用プロフィール', phone: '090-1234-5678', transport_arrangement: 'self', accommodation_arrangement: 'none', private_itinerary: 'no', terms_ack: true, contact_ack: true });
test('basic registration accepts minimum answers; publishing fields follow name and email', () => {
  assert.equal(rules.validate(base()).length, 0);
  assert.equal(rules.all.slice(0, 4).map(f => f.name).join(','), 'judge_name,email,affiliation,profile');
  for (const name of ['judge_name', 'email', 'profile', 'phone', 'transport_arrangement', 'accommodation_arrangement', 'private_itinerary', 'terms_ack', 'contact_ack']) {
    const d = base(); delete d[name]; assert.ok(rules.validate(d).some(e => e.name === name), name);
  }
});
test('food preferences are optional free text; removed and hidden fields are excluded', () => {
  assert.equal(rules.validate({ ...base(), dietary_requirements: '宗教上の理由で豚肉を控えています' }).length, 0);
  const data = rules.clean({ ...base(), dietary_requirements: '苦手な食材', lunch_allergy: 'yes', lunch_notes: 'old', outbound_origin: 'hidden', outbound_service_preference: 'old', shuttle_preference: 'yes', judge_id: 'forged' });
  assert.equal(data.dietary_requirements, '苦手な食材');
  for (const key of ['lunch_allergy', 'lunch_notes', 'outbound_origin', 'outbound_service_preference', 'shuttle_preference', 'judge_id']) assert.equal(key in data, false, key);
});
test('three transport choices; host requires dates and places but transport preferences are optional', () => {
  const d = { ...base(), transport_arrangement: 'host' };
  const errors = rules.validate(d).map(e => e.name);
  assert.ok(errors.includes('outbound_date') && errors.includes('return_date'));
  assert.ok(!errors.includes('outbound_transport') && !errors.includes('return_transport'));
  Object.assign(d, { outbound_date: '2027-01-10', return_date: '2027-01-12', outbound_origin: '東京駅', return_destination: '東京駅', outbound_transport: 'のぞみ123号' });
  assert.equal(rules.validate(d).length, 0);
  for (const choice of ['partial', 'none']) assert.ok(rules.validate({ ...base(), transport_arrangement: choice }).length);
  d.transport_arrangement = 'self';
  assert.equal(rules.validate(d).length, 0);
  for (const key of ['transport', 'accommodation']) {
    const other = { ...base(), [key + '_arrangement']: 'other' };
    assert.ok(rules.validate(other).some(e => e.name === key + '_consultation'));
    other[key + '_consultation'] = '相談内容'; assert.equal(rules.validate(other).length, 0);
  }
});
test('dates, nights, lengths, unknown options and acknowledgement types are checked', () => {
  const hotel = { ...base(), accommodation_arrangement: 'host', stay_before: 'yes', stay_after: 'yes', room_preference: 'non_smoking' };
  assert.equal(rules.validate(hotel).length, 0); assert.equal(rules.nights(hotel), 2);
  assert.equal(rules.nights({ ...hotel, stay_after: 'no' }), 1);
  assert.equal(rules.nights({ ...hotel, accommodation_arrangement: 'none' }), 0);
  for (const changes of [{ stay_before: '' }, { stay_after: '' }, { stay_before: 'no', stay_after: 'no' }, { stay_before: 'forged' }]) assert.ok(rules.validate({ ...hotel, ...changes }).length);
  for (const changes of [{ profile: 'a'.repeat(4001) }, { email: 'invalid' }, { transport_arrangement: 'forged' }, { terms_ack: 'true' }, { phone: 'abc' }, { accommodation_arrangement: 'self', accommodation_receipt_ack: true }]) assert.ok(rules.validate({ ...base(), ...changes }).length);
  for (const outbound_date of ['2027-02-30', 'invalid', '2027-01-12']) assert.ok(rules.validate({ ...base(), transport_arrangement: 'host', outbound_date, return_date: '2027-01-11', outbound_origin: '東京', return_destination: '東京' }).length);
});

test('GAS saves before/after stay answers, counts nights and drops obsolete dates', () => {
  for (const arrangement of ['host', 'self']) {
    const g = gas();
    const d = { ...base(), accommodation_arrangement: arrangement, stay_before: 'no', stay_after: 'yes', room_preference: 'non_smoking', accommodation_receipt_ack: true, checkin_date: '2027-01-10', accessibility_requirements: 'obsolete' };
    assert.equal(g.sandbox.judgeSubmit_({ ...d, stay_after: 'no' }).ok, false);
    assert.equal(g.sandbox.judgeSubmit_(d).ok, true);
    assert.equal(g.response().stay_before, 'no'); assert.equal(g.response().stay_after, 'yes');
    assert.equal(g.response().accommodation_nights, '1');
    assert.equal('checkin_date' in g.response(), false);
    assert.equal('accessibility_requirements' in g.response(), false);
  }
});

test('phone validation allows domestic and international formats and rejects malformed numbers', () => {
  for (const phone of ['090-1234-5678', '09012345678', '03-1234-5678', '０９０－１２３４－５６７８', '(03) 1234 5678', '+81 90 1234 5678']) assert.equal(rules.validate({ ...base(), phone }).length, 0, phone);
  for (const phone of ['', '12345678', '090123456', '090123456789', '090+12345678', '+0123456789', '+1234567890123456', '電話09012345678']) assert.ok(rules.validate({ ...base(), phone }).some(e => e.name === 'phone'), phone);
});

function gas() {
  const tables = new Map(), properties = new Map();
  let mailFail = false, saveFail = false, mailCount = 0, lastMail, locked = false, lastHtml;
  const sheet = name => ({
    getLastRow: () => tables.get(name).length,
    getLastColumn: () => Math.max(0, ...tables.get(name).map(r => r.length)),
    appendRow: row => tables.get(name).push([...row]), setFrozenRows() {},
    getRange: (row, col, count = 1, width = 1) => ({
      getValues: () => Array.from({ length: count }, (_, i) => Array.from({ length: width }, (_, j) => tables.get(name)[row - 1 + i]?.[col - 1 + j] ?? '')),
      setNumberFormat() { return this; },
      clearContent() { for (let i = 0; i < count; i++) for (let j = 0; j < width; j++) if (tables.get(name)[row - 1 + i]) tables.get(name)[row - 1 + i][col - 1 + j] = ''; return this; },
      setValues(values) {
        if (saveFail && name === 'Responses' && row > 1) throw Error('save failure');
        values.forEach((v, i) => { tables.get(name)[row - 1 + i] ||= []; v.forEach((x, j) => { tables.get(name)[row - 1 + i][col - 1 + j] = x; }); }); return this;
      }, setValue(v) { return this.setValues([[v]]); },
    }),
  });
  const book = { getId: () => 'test-book', getSheetByName: name => tables.has(name) ? sheet(name) : null, insertSheet: name => { tables.set(name, []); return sheet(name); } };
  const sandbox = vm.createContext({
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties.get(key) || null, setProperty: (key, v) => properties.set(key, v) }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, openById: () => book, flush() {} },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' }, computeDigest: (_, t) => [...crypto.createHash('sha256').update(t).digest()], formatDate: () => '2026/11/29 12:00:00' },
    LockService: { getScriptLock: () => ({ waitLock() { assert.equal(locked, false); locked = true; }, releaseLock() { locked = false; }, hasLock: () => locked }) },
    GmailApp: { getAliases: () => ['klea.ex+autoreply@gmail.com'], sendEmail(to, subject, body, options) { assert.equal(locked, false); mailCount++; lastMail = { to, subject, body, ...options }; if (mailFail) throw Error('mail failure'); } },
    HtmlService: { XFrameOptionsMode: { ALLOWALL: 'all' }, createHtmlOutput(html) { lastHtml = html; return { setXFrameOptionsMode() { return this; } }; } },
  });
  // The generated deployment artifact includes the exact frontend rules.
  vm.runInContext(server, sandbox);
  sandbox.setupJudgeRegistration();
  const configRow = key => tables.get('Config').find(r => r[0] === key);
  configRow('form_open')[1] = 'true';
  return { sandbox, tables, properties, configRow, failMail: () => { mailFail = true; }, failSave: (value = true) => { saveFail = value; }, get mailCount() { return mailCount; }, get lastMail() { return lastMail; }, get lastHtml() { return lastHtml; }, response: () => sandbox.judgeRows_(book.getSheetByName('Responses'), sandbox.judgeResponseHeaders_())[0] };
}
test('GAS accepts common registration without a roster; ignores forged IDs and saves once per email', () => {
  const g = gas();
  assert.equal(g.tables.has('Judges'), false);
  assert.equal(g.sandbox.judgeSubmit_({ ...base(), terms_ack: false }).ok, false);
  assert.equal(g.tables.get('Responses').length, 1);
  const submitted = { ...base(), judge_id: 'judge-2', additional_notes: '=HYPERLINK("https://example.com")', outbound_origin: 'stale secret' };
  const result = g.sandbox.judgeSubmit_(submitted);
  assert.equal(result.ok, true); assert.equal(result.mailSent, true);
  assert.notEqual(g.response().judge_id, 'judge-2'); assert.equal(g.response().judge_name, base().judge_name);
  assert.equal(g.response().additional_notes[0], "'"); assert.equal(g.response().outbound_origin, '');
  assert.equal(g.response().mail_status, 'sent');
  assert.equal(g.sandbox.judgeSubmit_(submitted).ok, true);
  assert.equal(g.mailCount, 1); assert.equal(g.tables.get('Responses').length, 2);
  assert.equal(g.sandbox.judgeSubmit_({ ...base(), email: 'JUDGE@example.com', profile: '変更した回答' }).requiresOverwrite, true);
  assert.equal(g.response().profile, base().profile);
  assert.equal(g.sandbox.judgeExisting_('judge-2'), undefined);
  assert.equal(g.sandbox.judgeSubmit_({ ...base(), email: 'other@example.com' }).ok, true);
  assert.equal(g.tables.get('Responses').length, 3); assert.equal(g.mailCount, 2);
});

test('setup is repeatable, repairs recognized header-only sheets, and preserves populated data', () => {
  const g = gas();
  g.tables.set('Judges', [['judge_id', 'judge_name', 'access_token_hash'], ['legacy-id', '旧名簿', 'legacy-hash']]);
  const originalJudges = JSON.stringify(g.tables.get('Judges'));
  const originalConfig = JSON.stringify(g.tables.get('Config'));
  g.tables.get('Responses')[0][3] = 'old_header';
  g.sandbox.setupJudgeRegistration();
  assert.notEqual(g.tables.get('Responses')[0][3], 'old_header');
  assert.equal(JSON.stringify(g.tables.get('Judges')), originalJudges);
  assert.equal(JSON.stringify(g.tables.get('Config')), originalConfig);
  assert.equal(g.sandbox.judgeSubmit_(base()).ok, true);
  g.tables.get('Responses')[0][3] = 'old_header';
  const before = JSON.stringify(g.tables.get('Responses'));
  assert.throws(() => g.sandbox.setupJudgeRegistration(), /Responses.*4列目/);
  assert.equal(JSON.stringify(g.tables.get('Responses')), before);
  const unknown = gas();
  unknown.tables.set('Responses', [['unrecognized', 'headers']]);
  assert.throws(() => unknown.sandbox.setupJudgeRegistration(), /Responses.*1列目/);
  assert.deepEqual(unknown.tables.get('Responses'), [['unrecognized', 'headers']]);
});
test('GAS separates save failure, mail failure, and receipt privacy', () => {
  const g = gas(); g.failMail();
  const d = { ...base(), dietary_requirements: 'allergy-secret', accessibility_requirements: 'support-secret', additional_notes: 'note-secret' };
  const result = g.sandbox.judgeSubmit_(d);
  assert.equal(result.ok, true); assert.equal(result.mailSent, false); assert.equal(g.response().mail_status, 'failed');
  assert.ok(g.lastMail.body.includes('allergy-secret'));
  assert.equal(g.lastMail.body.includes('support-secret'), false); // Removed fields remain excluded from accepted data.
  assert.ok(g.lastMail.body.includes('note-secret'));
  assert.equal(g.sandbox.judgeSubmit_(d).mailSent, false); assert.equal(g.mailCount, 1);
  const broken = gas(); broken.failSave();
  assert.throws(() => broken.sandbox.judgeSubmit_(base())); assert.equal(broken.mailCount, 0); assert.equal(broken.response(), undefined);
});

test('receipt follows the requested template, addresses and condition for host arrangements', () => {
  const g = gas();
  for (const transport of ['host', 'self', 'other']) for (const hotel of ['host', 'self', 'none', 'other']) {
    const mail = g.sandbox.judgeReceipt_({ ...base(), affiliation: '試験結社', additional_notes: '一般連絡', transport_arrangement: transport, accommodation_arrangement: hotel, stay_before: 'yes', stay_after: 'no', submitted_at: new Date() }, {});
    const target = transport === 'host' ? (hotel === 'host' ? '交通手段・宿泊' : '交通手段') : (hotel === 'host' ? '宿泊' : '');
    const arrangements = mail.body.split('\n\n').filter(p => p.includes('調整を進めさせていただきます'));
    assert.equal(arrangements.length, target ? 1 : 0, transport + '/' + hotel);
    if (target) assert.ok(arrangements[0].startsWith(target + 'については、'));
    for (const text of ['種別：審査員', 'お名前：試験 太郎', '所属・結社等：試験結社', 'プロフィール：\n試験用プロフィール', '内容を確認しました。', '一般連絡', 'フォーム送信日時：', '同じメールアドレスでフォームを再送']) assert.ok(mail.body.includes(text), text);
    assert.ok(mail.subject.startsWith('【自動返信】試験 太郎様'));
    assert.equal(mail.options.from, 'klea.ex+autoreply@gmail.com');
    assert.equal(mail.options.cc, 'klea.ex+khb@gmail.com');
    assert.equal(mail.options.replyTo, 'klea.ex+khb@gmail.com');
  }
  assert.ok(g.sandbox.checkJudgeMailSender().includes('メールは送信していません'));
  g.sandbox.GmailApp.getAliases = () => [];
  assert.throws(() => g.sandbox.checkJudgeMailSender(), /送信元エイリアス/);
});

test('receipt includes all active answers, grouped by section, including meals and consultations', () => {
  const g = gas();
  const data = { ...base(), dietary_requirements: '卵のアレルギー', transport_arrangement: 'host', transport_notes: '交通の配慮事項', accommodation_arrangement: 'host', accommodation_notes: '宿泊の配慮事項', stay_before: 'yes', stay_after: 'no', private_itinerary: 'yes', private_itinerary_notes: '私用の旅程', additional_notes: 'そのほかの連絡', submitted_at: new Date() };
  const mail = g.sandbox.judgeReceipt_(data, {});
  for (const answer of ['卵のアレルギー', '交通の配慮事項', '宿泊の配慮事項', '私用の旅程', 'そのほかの連絡']) assert.ok(mail.body.includes(answer), answer);
  assert.ok(mail.body.includes('（未記入）'));
  for (const section of rules.sections) assert.ok(mail.body.includes('\n\n【' + section.title + '】'), section.title);
  assert.equal(mail.body.includes('一部のご回答はメール本文には記載しておりません'), false);
  const consultation = g.sandbox.judgeReceipt_({ ...data, transport_arrangement: 'other', accommodation_arrangement: 'other', transport_consultation: '交通の相談内容', accommodation_consultation: '宿泊の相談内容' }, {});
  assert.ok(consultation.body.includes('交通の相談内容')); assert.ok(consultation.body.includes('宿泊の相談内容'));
  assert.equal(consultation.body.includes('交通の配慮事項'), false); // Hidden branches are not answers to this submission.
});
test('closed and expired receptions reject new registrations', () => {
  const g = gas(); g.configRow('form_open')[1] = 'false';
  assert.equal(g.sandbox.judgeSubmit_(base()).ok, false);
  g.configRow('form_open')[1] = 'true'; g.configRow('response_deadline')[1] = '2000-01-01T23:59:59+09:00';
  assert.equal(g.sandbox.judgeSubmit_(base()).ok, false); assert.equal(g.mailCount, 0);
});

function prepareOverwrite(g, changes = {}) {
  const data = { ...base(), profile: '変更後のプロフィール', ...changes };
  const check = g.sandbox.judgeSubmit_(data);
  assert.equal(check.requiresOverwrite, true);
  const sent = g.sandbox.judgeRequestEditCode_({ ...data, expectedVersion: check.version });
  assert.equal(sent.ok, true);
  const code = g.lastMail.body.match(/\n\n(\d{6})\n\n/)[1];
  return { ...data, overwrite: true, expectedVersion: check.version, challengeId: sent.challengeId, code };
}
test('overwrite needs confirmation and an emailed code; preserves history and sends a change receipt', () => {
  const g = gas(); g.sandbox.judgeSubmit_(base());
  const original = g.response();
  const changed = { ...base(), profile: '変更後のプロフィール' };
  assert.equal(g.sandbox.judgeSubmit_(changed).requiresOverwrite, true);
  assert.equal(g.sandbox.judgeSubmit_({ ...changed, overwrite: true }).ok, false);
  assert.equal(g.response().profile, base().profile); assert.equal(g.mailCount, 1);
  const approved = prepareOverwrite(g);
  assert.equal(g.lastMail.to, base().email);
  assert.equal(g.lastMail.cc, undefined); // Verification codes are never copied to operators.
  assert.equal(g.lastMail.from, 'klea.ex+autoreply@gmail.com');
  const state = JSON.parse(g.properties.get(g.sandbox.judgeEditKey_(base().email)));
  assert.equal(state.plainCode, undefined); assert.notEqual(state.codeHash, approved.code);
  assert.equal(g.sandbox.judgeSubmit_(approved).overwritten, true);
  assert.equal(g.tables.get('Responses').length, 2);
  assert.equal(g.response().judge_id, original.judge_id);
  assert.equal(g.response().profile, changed.profile);
  assert.equal(g.response().submitted_at, original.submitted_at);
  const historyHeaders = ['archived_at', ...g.sandbox.judgeResponseHeaders_()];
  const history = g.sandbox.judgeRows_({ getLastRow: () => g.tables.get('ResponsesHistory').length, getRange: () => ({ getValues: () => g.tables.get('ResponsesHistory').slice(1) }) }, historyHeaders);
  assert.equal(history[0].profile, base().profile);
  assert.equal(g.tables.get('Management').length, 2);
  assert.ok(g.lastMail.subject.includes('登録内容変更のお知らせ'));
  assert.equal(g.lastMail.cc, 'klea.ex+khb@gmail.com');
  const count = g.mailCount;
  assert.equal(g.sandbox.judgeSubmit_(approved).ok, true); assert.equal(g.mailCount, count);
  assert.equal(g.sandbox.judgeSubmit_({ ...approved, profile: '再利用攻撃' }).ok, false);
});
test('edit codes are bound to the proposed answers, expire and lock after five mistakes', () => {
  const g = gas(); g.sandbox.judgeSubmit_(base()); const approved = prepareOverwrite(g);
  assert.equal(g.sandbox.judgeSubmit_({ ...approved, profile: 'コード送信後に変えた内容' }).ok, false);
  const wrongCode = approved.code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal(g.sandbox.judgeSubmit_({ ...approved, code: wrongCode }).ok, false);
  assert.equal(g.sandbox.judgeSubmit_(approved).ok, false);
  assert.equal(g.response().profile, base().profile);
  const expired = gas(); expired.sandbox.judgeSubmit_(base()); const old = prepareOverwrite(expired);
  const key = expired.sandbox.judgeEditKey_(base().email), state = JSON.parse(expired.properties.get(key));
  state.expiresAt = Date.now() - 1; expired.properties.set(key, JSON.stringify(state));
  assert.equal(expired.sandbox.judgeSubmit_(old).ok, false);
  assert.equal(expired.response().profile, base().profile);
});
test('code resends are limited, closed forms reject edits and failed code mail cannot authorize', () => {
  const g = gas(); g.sandbox.judgeSubmit_(base()); const approved = prepareOverwrite(g);
  const count = g.mailCount;
  assert.equal(g.sandbox.judgeRequestEditCode_(approved).ok, false); assert.equal(g.mailCount, count);
  g.configRow('form_open')[1] = 'false';
  assert.equal(g.sandbox.judgeSubmit_(approved).ok, false);
  assert.equal(g.sandbox.judgeRequestEditCode_(approved).ok, false);
  const failed = gas(); failed.sandbox.judgeSubmit_(base()); failed.failMail();
  const data = { ...base(), profile: '変更' }, check = failed.sandbox.judgeSubmit_(data);
  assert.equal(failed.sandbox.judgeRequestEditCode_({ ...data, expectedVersion: check.version }).ok, false);
  assert.equal(failed.response().profile, base().profile);
  assert.equal(JSON.parse(failed.properties.get(failed.sandbox.judgeEditKey_(base().email))).codeHash, '');
});
test('failed overwrite writes can be retried without duplicating history', () => {
  const g = gas(); g.sandbox.judgeSubmit_(base()); const approved = prepareOverwrite(g);
  g.failSave(); assert.throws(() => g.sandbox.judgeSubmit_(approved));
  assert.equal(g.response().profile, base().profile);
  g.failSave(false); assert.equal(g.sandbox.judgeSubmit_(approved).ok, true);
  assert.equal(g.tables.get('ResponsesHistory').length, 2);
});
test('GAS transport does not expose other responses or allow script injection', () => {
  const g = gas();
  const post = (action, origin = 'https://kleaex.github.io') => g.sandbox.doPost({ parameter: { action, replyOrigin: origin, requestId: crypto.randomUUID(), payload: JSON.stringify(base()) } });
  post('load'); assert.ok(g.lastHtml.includes('"ok":true')); assert.equal(g.lastHtml.includes('judge_name'), false);
  post('load', 'https://evil.example'); assert.equal(g.lastHtml, 'アクセスできません。');
  g.configRow('venue_name')[1] = '</script><script>alert(1)</script>';
  post('load'); assert.equal(g.lastHtml.includes('</script><script>'), false); assert.ok(g.lastHtml.includes('\\u003c'));
  post('submit'); assert.equal(g.response().mail_status, 'sent'); post('load'); assert.equal(g.lastHtml.includes('"submitted":true'), false); assert.equal(g.lastHtml.includes('試験用プロフィール'), false); assert.equal(g.lastHtml.includes(base().email), false);
});

// Run the real frontend controller against a small DOM harness and a simulated
// HtmlService response. This checks the flow, not browser rendering or live GAS.
async function frontend({ submitFails = false, preview = false, existingRegistration = false } = {}) {
  const ids = new Map(), listeners = new Map(), requests = [];
  class Element {
    constructor(tag) { this.tagName = tag; this.children = []; this.value = ''; this.checked = false; this.hidden = false; this.handlers = {}; this.classList = { toggle() {} }; }
    set id(v) { this._id = v; ids.set(v, this); } get id() { return this._id; }
    append(...items) { items.forEach(item => { item.parent = this; this.children.push(item); }); }
    prepend(...items) { items.forEach(item => { item.parent = this; }); this.children.unshift(...items); }
    insertBefore(item, ref) { assert.ok(this.children.includes(ref)); item.parent = this; this.children.splice(this.children.indexOf(ref), 0, item); }
    get previousElementSibling() { return this.parent?.children[this.parent.children.indexOf(this) - 1]; }
    setAttribute(k, v) { this[k] = v; } removeAttribute(k) { delete this[k]; }
    replaceChildren(...items) { this.children = []; this.append(...items); }
    addEventListener(k, fn) { this.handlers[k] = fn; }
    focus(options) { this.focused = true; this.focusOptions = options; }
    scrollIntoView(options) { this.scrollOptions = options; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
    submit() {
      const data = Object.fromEntries(this.children.map(c => [c.name, c.value])); requests.push(data);
      const payload = JSON.parse(data.payload);
      const result = data.action === 'load' ? { ok: true, config: {} } : submitFails ? { ok: false, message: '試験用保存エラー' } : data.action === 'request-edit-code' ? { ok: true, challengeId: 'challenge-1', message: '確認コードを送信しました。' } : existingRegistration && !payload.overwrite ? { ok: true, requiresOverwrite: true, version: 'version-1' } : { ok: true, mailSent: false, overwritten: !!payload.overwrite };
      for (const fn of listeners.get('message') || []) fn({ origin: 'https://script.google.com', data: { ...result, source: 'khb2027-judges', action: data.action, requestId: data.requestId } });
    }
  }
  const make = (tag, id) => { const e = new Element(tag); if (id) e.id = id; return e; };
  const body = make('body'); const form = make('form');
  form.append(make('section', 'privacy'), make('div', 'errors'), make('div', 'actions'));
  const steps = [make('li'), make('li'), make('li')];
  for (const id of ['intro', 'status', 'review', 'complete', 'review-content', 'mail-status', 'edit', 'send', 'event-details', 'preview-notice', 'completion-heading', 'overwrite-dialog', 'overwrite-code-form', 'overwrite-code-fields', 'overwrite-code', 'overwrite-status', 'overwrite-request', 'overwrite-confirm', 'overwrite-cancel']) body.append(make('div', id));
  body.append(form);
  const win = { scrollTo(options) { this.scrollOptions = options; }, addEventListener(k, fn) { const set = listeners.get(k) || new Set(); set.add(fn); listeners.set(k, set); }, removeEventListener(k, fn) { listeners.get(k)?.delete(fn); } };
  const document = { body, createElement: tag => make(tag), createTextNode: text => ({ textContent: text }), getElementById: id => ids.get(id) || null, querySelector: () => form, querySelectorAll: () => steps };
  const c = vm.createContext({ window: win, document, crypto, URLSearchParams, setTimeout, clearTimeout, location: { hash: '', pathname: '/khb2027/judges/', search: '', origin: 'http://localhost:8766' } });
  vm.runInContext(schema, c); win.JudgeForm = c.JudgeForm;
  const code = fs.readFileSync(path.join(__dirname, 'form.js'), 'utf8').replace(/const JUDGE_GAS_URL = '[^']*';/, preview ? "const JUDGE_GAS_URL = '';" : "const JUDGE_GAS_URL = 'https://script.google.com/test';");
  vm.runInContext(code, c); await new Promise(resolve => setImmediate(resolve));
  return { ids, form, requests, c, fill(d) {
    for (const [name, value] of Object.entries(d)) {
      const field = vm.runInContext(`controls.get(${JSON.stringify(name)})`, c);
      field.inputs.forEach(i => { if (i.type === 'radio' || i.type === 'checkbox') i.checked = typeof value === 'boolean' ? value : Array.isArray(value) ? value.includes(i.value) : i.value === value; else i.value = value; });
    }
    form.handlers.change();
  } };
}
test('frontend builds sections in order and completes review/edit/submit without hidden values', async () => {
  const ui = await frontend();
  assert.equal(ui.form.hidden, false);
  assert.equal(ui.form.children[0].children[0].children[1].textContent, '基本情報');
  assert.equal(ui.form.children[1].children[0].children[1].textContent, '昼食について');
  assert.equal(ui.form.children.at(-3).id, 'privacy');
  ui.fill({ ...base(), outbound_origin: 'hidden-secret' });
  assert.equal(ui.ids.get('field-outbound_origin').hidden, true);
  ui.form.handlers.submit({ preventDefault() {} });
  assert.equal(ui.ids.get('review').hidden, false); assert.equal(ui.form.hidden, true);
  assert.equal(ui.c.window.scrollOptions.top, 0);
  assert.equal(ui.ids.get('review').focusOptions.preventScroll, true);
  ui.ids.get('edit').onclick(); assert.equal(ui.form.hidden, false);
  assert.equal(ui.ids.get('judge_name').value, base().judge_name);
  ui.form.handlers.submit({ preventDefault() {} });
  await ui.ids.get('send').onclick();
  assert.equal(ui.ids.get('complete').hidden, false);
  assert.match(ui.ids.get('mail-status').textContent, /登録は完了/);
  assert.equal(JSON.parse(ui.requests[1].payload).outbound_origin, undefined);
  await ui.ids.get('send').onclick(); assert.equal(ui.requests.length, 2);
});
test('frontend keeps answers after save error and enables retry', async () => {
  const ui = await frontend({ submitFails: true });
  ui.fill(base()); ui.form.handlers.submit({ preventDefault() {} });
  await ui.ids.get('send').onclick();
  assert.equal(ui.ids.get('status').textContent, '試験用保存エラー');
  assert.equal(ui.ids.get('send').disabled, false); assert.equal(ui.ids.get('edit').disabled, false);
  ui.ids.get('edit').onclick(); assert.equal(ui.ids.get('profile').value, base().profile);
});

test('overwrite dialog supports cancellation, code entry and confirmed resubmission', async () => {
  const ui = await frontend({ existingRegistration: true });
  ui.fill(base()); ui.form.handlers.submit({ preventDefault() {} });
  await ui.ids.get('send').onclick();
  assert.equal(ui.ids.get('overwrite-dialog').open, true);
  assert.equal(ui.requests.length, 2);
  ui.ids.get('overwrite-cancel').onclick();
  assert.equal(ui.ids.get('overwrite-dialog').open, false); assert.equal(ui.requests.length, 2);
  await ui.ids.get('send').onclick();
  await ui.ids.get('overwrite-request').onclick();
  assert.equal(ui.requests.at(-1).action, 'request-edit-code');
  assert.equal(ui.ids.get('overwrite-code-fields').hidden, false);
  ui.ids.get('overwrite-code').value = '123';
  const before = ui.requests.length;
  await ui.ids.get('overwrite-code-form').handlers.submit({ preventDefault() {} });
  assert.equal(ui.requests.length, before);
  ui.ids.get('overwrite-code').value = '123456';
  await ui.ids.get('overwrite-code-form').handlers.submit({ preventDefault() {} });
  const payload = JSON.parse(ui.requests.at(-1).payload);
  assert.equal(payload.overwrite, true); assert.equal(payload.expectedVersion, 'version-1');
  assert.equal(payload.challengeId, 'challenge-1'); assert.equal(payload.code, '123456');
  assert.equal(ui.ids.get('overwrite-dialog').open, false);
  assert.equal(ui.ids.get('completion-heading').textContent, '登録内容の変更を受け付けました');
});

test('phone warning appears beside the field on blur or review and clears after correction', async () => {
  const ui = await frontend();
  ui.fill({ ...base(), phone: '123' });
  assert.equal(ui.ids.get('phone-error').hidden, true);
  ui.ids.get('phone').handlers.blur();
  assert.equal(ui.ids.get('phone-error').hidden, false);
  assert.ok(ui.ids.get('phone-error').textContent.includes('電話番号を確認'));
  assert.equal(ui.ids.get('phone')['aria-invalid'], 'true');
  assert.ok(ui.ids.get('phone')['aria-describedby'].includes('phone-error'));
  ui.fill({ phone: '09012345678' });
  assert.equal(ui.ids.get('phone-error').hidden, true);
  assert.equal(ui.ids.get('phone')['aria-invalid'], undefined);
  const untouched = await frontend();
  untouched.fill({ ...base(), phone: 'abc' });
  untouched.form.handlers.submit({ preventDefault() {} });
  assert.equal(untouched.form.hidden, false);
  assert.equal(untouched.ids.get('phone-error').hidden, false);
  assert.equal(untouched.ids.get('phone').focused, true);
});

test('main form opens without backend or token, supports branches and never sends', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('<script src="form.js" defer></script>'));
  assert.equal(html.includes('type="module"'), false);
  const ui = await frontend({ preview: true });
  assert.equal(ui.form.hidden, false); assert.equal(ui.ids.get('preview-notice').hidden, false);
  assert.equal(ui.requests.length, 0);
  ui.fill({ ...base(), transport_arrangement: 'host', accommodation_arrangement: 'host' });
  for (const id of ['dietary_requirements', 'outbound_date', 'return_date', 'stay_before', 'stay_after']) assert.equal(ui.ids.get('field-' + id).hidden, false, id);
  assert.equal(ui.ids.has('field-shuttle_preference'), false);
  assert.equal(ui.ids.get('affiliation').tagName, 'input');
  assert.equal(ui.ids.get('phone').placeholder, '例）09012345678');
  const profileReference = ui.ids.get('profile-note').children.find(n => n.tagName === 'a');
  assert.equal(profileReference.href, 'https://ksluweb.github.io/khb2026/index.html#entry');
  assert.equal(profileReference.target, '_blank');
  for (const name of ['outbound_transport', 'return_transport']) {
    const f = rules.all.find(f => f.name === name); assert.equal(f.type, 'text'); assert.equal(f.required, false);
  }
  assert.equal(vm.runInContext("controls.get('judge_name').necessity.textContent", ui.c), '*');
  assert.equal(vm.runInContext("controls.get('affiliation').necessity.hidden", ui.c), true);
  assert.ok(rules.sections.find(s => s.title === '宿泊先の手配').note.includes('遠方よりお越しの先生方で、宿泊が必要な場合'));
  for (const name of ['transport_receipt_ack', 'accommodation_receipt_ack']) assert.equal(ui.ids.has('field-' + name), false, name);
  assert.ok(rules.all.find(f => f.name === 'terms_ack').note.includes('ご案内文書'));
  assert.equal(rules.all.find(f => f.name === 'terms_ack').checkLabel, '内容を確認しました。');
  assert.equal(ui.ids.has('field-self_transport_methods'), false);
  for (const name of ['self_transport_origin', 'arrival_date', 'arrival_time', 'departure_date', 'departure_time']) assert.equal(ui.ids.has('field-' + name), false);
  assert.equal(rules.sections.some(s => s.title === '現地での滞在予定'), false);
  for (const name of ['transport_receipt_ack', 'accommodation_receipt_ack']) assert.equal(ui.ids.has('field-' + name), false);
  const confirmation = rules.all.find(f => f.name === 'terms_ack');
  assert.ok(confirmation.note.includes('ご案内文書'));
  assert.equal(confirmation.checkLabel, '内容を確認しました。');
  assert.equal(confirmation.note.includes('承諾'), false);
  assert.equal(ui.ids.has('field-breakfast_preference'), false);
  assert.ok(rules.sections.find(s => s.title === '交通機関の手配').note.includes('普通席またはエコノミークラス相当でのお支払い'));
  assert.ok(rules.all.find(f => f.name === 'transport_arrangement').options.find(o => o.value === 'self').label.includes('近隣にお住まいの場合を含む'));
  const guidance = vm.runInContext("controls.get('accommodation_arrangement').guidance", ui.c);
  const hostGuidance = guidance.find(g => g.value === 'host').wrap;
  const selfGuidance = guidance.find(g => g.value === 'self').wrap;
  assert.equal(hostGuidance.children[0].textContent, '主催者による宿泊手配の場合');
  assert.ok(hostGuidance.children[2].textContent.includes('お一人様1室'));
  assert.ok(rules.sections.find(s => s.title === '宿泊先の手配').note.includes('20,000円（消費税・宿泊税等を含む）'));
  assert.ok(selfGuidance.children[1].textContent.includes('ご予約前'));
  assert.equal(selfGuidance.hidden, true);
  ui.fill({ accommodation_arrangement: 'self' });
  assert.equal(selfGuidance.hidden, false);
  assert.equal(hostGuidance.hidden, true);
  ui.fill({ stay_before: 'yes', stay_after: 'yes' });
  assert.equal(ui.ids.get('nights').textContent, 'ご希望の宿泊数：2泊');
  ui.fill({ stay_after: 'no' });
  assert.equal(ui.ids.get('nights').textContent, 'ご希望の宿泊数：1泊');
  ui.fill({ stay_before: 'no' });
  assert.equal(ui.ids.get('stay-error').hidden, false);
  assert.ok(ui.ids.get('stay-error').textContent.includes('宿泊不要'));
  assert.equal(ui.ids.get('stay_before-0')['aria-invalid'], 'true');
  ui.fill({ stay_after: 'yes' });
  assert.equal(ui.ids.get('stay-error').hidden, true);
  assert.equal(ui.ids.get('stay_before-0')['aria-invalid'], undefined);
  ui.fill({ stay_after: 'no' });
  assert.equal(ui.ids.get('stay-error').hidden, false);
  ui.fill({ accommodation_arrangement: 'none' });
  assert.equal(ui.ids.get('stay-error').hidden, true);
  ui.fill({ accommodation_arrangement: 'self', stay_before: 'yes' });
  for (const name of ['checkin_date', 'checkout_date', 'self_checkin_date', 'self_checkout_date', 'checkin_time', 'accessibility_requirements']) assert.equal(ui.ids.has('field-' + name), false, name);
  assert.equal(rules.all.find(f => f.name === 'judge_name').label, 'お名前');
  assert.ok(rules.all.find(f => f.name === 'private_itinerary').note.includes('旅費のお取り扱いについて事前にご相談'));
  ui.form.handlers.submit({ preventDefault() {} }); assert.equal(ui.ids.get('errors').hidden, false);
  ui.fill(base()); ui.form.handlers.submit({ preventDefault() {} });
  assert.equal(ui.ids.get('review').hidden, false); assert.equal(ui.ids.get('send').disabled, true);
  await ui.ids.get('send').onclick(); assert.equal(ui.requests.length, 0);
  await assert.rejects(vm.runInContext("rpc('submit', {})", ui.c), /プレビューでは通信/);
  ui.ids.get('edit').onclick(); assert.equal(ui.form.hidden, false);
});

test('configured common form opens with blank fields and no token; GAS artifact matches sources', async () => {
  const ui = await frontend();
  assert.equal(ui.form.hidden, false);
  assert.equal(ui.requests.length, 1);
  assert.equal('token' in ui.requests[0], false);
  assert.equal(ui.ids.get('judge_name').value, ''); assert.equal(ui.ids.get('email').value, '');
  assert.deepEqual(Object.keys(buildOutputs()), ['gas/judges.gs']);
  for (const [name, expected] of Object.entries(buildOutputs())) assert.equal(fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n/g, '\n'), expected, name + ' must be regenerated');
});
