const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const path = require('node:path');
const schema = fs.readFileSync(path.join(__dirname, 'schema.js'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, 'gas/judges.gs'), 'utf8');
const ctx = vm.createContext({}); vm.runInContext(schema, ctx);
const rules = ctx.JudgeForm;
const base = () => ({ judge_name: '試験 太郎', email: 'judge@example.com', affiliation: '', profile: '試験用プロフィール', phone: '090-1234-5678', transport_arrangement: 'self', transport_receipt_ack: true, accommodation_arrangement: 'none', private_itinerary: 'no', terms_ack: true, contact_ack: true });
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
  d.transport_arrangement = 'self'; d.transport_receipt_ack = true;
  assert.equal(rules.validate(d).length, 0);
  delete d.transport_receipt_ack; assert.ok(rules.validate(d).some(e => e.name === 'transport_receipt_ack'));
  for (const key of ['transport', 'accommodation']) {
    const other = { ...base(), [key + '_arrangement']: 'other' };
    assert.ok(rules.validate(other).some(e => e.name === key + '_consultation'));
    other[key + '_consultation'] = '相談内容'; assert.equal(rules.validate(other).length, 0);
  }
});
test('dates, nights, lengths, unknown options and acknowledgement types are checked', () => {
  const hotel = { ...base(), accommodation_arrangement: 'host', checkin_date: '2027-01-10', checkout_date: '2027-01-12', room_preference: 'non_smoking' };
  assert.equal(rules.validate(hotel).length, 0); assert.equal(rules.nights(hotel), 2);
  for (const end of ['2027-01-10', '2027-01-09', '2027-02-30']) assert.ok(rules.validate({ ...hotel, checkout_date: end }).length);
  for (const changes of [{ profile: 'a'.repeat(4001) }, { email: 'invalid' }, { transport_arrangement: 'forged' }, { terms_ack: 'true' }, { phone: 'abc' }, { accommodation_arrangement: 'self', self_checkin_date: '2027-01-11', self_checkout_date: '2027-01-10', accommodation_receipt_ack: true }]) assert.ok(rules.validate({ ...base(), ...changes }).length);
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
    appendRow: row => tables.get(name).push([...row]), setFrozenRows() {},
    getRange: (row, col, count = 1, width = 1) => ({
      getValues: () => Array.from({ length: count }, (_, i) => Array.from({ length: width }, (_, j) => tables.get(name)[row - 1 + i]?.[col - 1 + j] ?? '')),
      setNumberFormat() { return this; },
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
    MailApp: { sendEmail(mail) { assert.equal(locked, false); mailCount++; lastMail = mail; if (mailFail) throw Error('mail failure'); } },
    HtmlService: { XFrameOptionsMode: { ALLOWALL: 'all' }, createHtmlOutput(html) { lastHtml = html; return { setXFrameOptionsMode() { return this; } }; } },
  });
  // Load in either order: top-level GAS initialization must not depend on file order.
  vm.runInContext(server, sandbox); vm.runInContext(schema, sandbox);
  sandbox.setupJudgeRegistration();
  const configRow = key => tables.get('Config').find(r => r[0] === key);
  configRow('form_open')[1] = 'true';
  const token = 'a'.repeat(64), secondToken = 'b'.repeat(64);
  tables.get('Judges').push(['judge-1', '既存氏名', '既存所属', 'old@example.com', sandbox.judgeHash_(token), '未回答', '']);
  tables.get('Judges').push(['judge-2', '別の審査員', '', 'other@example.com', sandbox.judgeHash_(secondToken), '未回答', '']);
  return { sandbox, tables, token, secondToken, configRow, failMail: () => { mailFail = true; }, failSave: () => { saveFail = true; }, get mailCount() { return mailCount; }, get lastMail() { return lastMail; }, get lastHtml() { return lastHtml; }, response: () => sandbox.judgeExisting_('judge-1') };
}
test('GAS authenticates invitations; forged identity ignored; save and mail occur once', () => {
  const g = gas();
  assert.equal(g.sandbox.judgeSubmit_('c'.repeat(64), base()).ok, false);
  assert.equal(g.sandbox.judgeSubmit_(g.token, { ...base(), terms_ack: false }).ok, false);
  assert.equal(g.tables.get('Responses').length, 1);
  const result = g.sandbox.judgeSubmit_(g.token, { ...base(), judge_id: 'judge-2', additional_notes: '=HYPERLINK("https://example.com")', outbound_origin: 'stale secret' });
  assert.equal(result.ok, true); assert.equal(result.mailSent, true);
  assert.equal(g.response().judge_id, 'judge-1'); assert.equal(g.response().judge_name, base().judge_name);
  assert.equal(g.response().additional_notes[0], "'"); assert.equal(g.response().outbound_origin, '');
  assert.equal(g.response().mail_status, 'sent');
  assert.equal(g.sandbox.judgeSubmit_(g.token, base()).ok, true);
  assert.equal(g.mailCount, 1); assert.equal(g.tables.get('Responses').length, 2);
  assert.equal(g.sandbox.judgeExisting_('judge-2'), undefined);
});
test('GAS separates save failure, mail failure, and receipt privacy', () => {
  const g = gas(); g.failMail();
  const d = { ...base(), dietary_requirements: 'allergy-secret', accessibility_requirements: 'support-secret', additional_notes: 'note-secret' };
  const result = g.sandbox.judgeSubmit_(g.token, d);
  assert.equal(result.ok, true); assert.equal(result.mailSent, false); assert.equal(g.response().mail_status, 'failed');
  for (const secret of ['allergy-secret', 'support-secret', 'note-secret', g.token]) assert.equal(g.lastMail.body.includes(secret), false);
  assert.equal(g.sandbox.judgeSubmit_(g.token, d).mailSent, false); assert.equal(g.mailCount, 1);
  const broken = gas(); broken.failSave();
  assert.throws(() => broken.sandbox.judgeSubmit_(broken.token, base())); assert.equal(broken.mailCount, 0); assert.equal(broken.response(), undefined);
});
test('closed and expired receptions reject new registrations', () => {
  const g = gas(); g.configRow('form_open')[1] = 'false';
  assert.equal(g.sandbox.judgeSubmit_(g.token, base()).ok, false);
  g.configRow('form_open')[1] = 'true'; g.configRow('response_deadline')[1] = '2000-01-01T23:59:59+09:00';
  assert.equal(g.sandbox.judgeSubmit_(g.token, base()).ok, false); assert.equal(g.mailCount, 0);
});
test('GAS transport does not expose other responses or allow script injection', () => {
  const g = gas();
  const post = (action, token = g.token, origin = 'https://kleaex.github.io') => g.sandbox.doPost({ parameter: { action, token, replyOrigin: origin, requestId: crypto.randomUUID(), payload: JSON.stringify(base()) } });
  post('load'); assert.ok(g.lastHtml.includes('既存氏名')); assert.equal(g.lastHtml.includes('other@example.com'), false); assert.equal(g.lastHtml.includes(g.token), false);
  post('load', g.token, 'https://evil.example'); assert.equal(g.lastHtml, 'アクセスできません。');
  g.tables.get('Judges')[1][1] = '</script><script>alert(1)</script>';
  post('load'); assert.equal(g.lastHtml.includes('</script><script>'), false); assert.ok(g.lastHtml.includes('\\u003c'));
  post('submit'); assert.equal(g.response().mail_status, 'sent'); post('load'); assert.ok(g.lastHtml.includes('"submitted":true')); assert.equal(g.lastHtml.includes('試験用プロフィール'), false);
});

// Run the real frontend controller against a small DOM harness and a simulated
// HtmlService response. This checks the flow, not browser rendering or live GAS.
async function frontend({ submitFails = false, preview = false } = {}) {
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
    focus() { this.focused = true; }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); }
    submit() {
      const data = Object.fromEntries(this.children.map(c => [c.name, c.value])); requests.push(data);
      const result = data.action === 'load' ? { ok: true, config: {}, judge: {} } : submitFails ? { ok: false, message: '試験用保存エラー' } : { ok: true, mailSent: false };
      for (const fn of listeners.get('message') || []) fn({ origin: 'https://script.google.com', data: { ...result, source: 'khb2027-judges', action: data.action, requestId: data.requestId } });
    }
  }
  const make = (tag, id) => { const e = new Element(tag); if (id) e.id = id; return e; };
  const body = make('body'); const form = make('form');
  form.append(make('section', 'privacy'), make('div', 'errors'), make('div', 'actions'));
  const steps = [make('li'), make('li'), make('li')];
  for (const id of ['intro', 'status', 'review', 'complete', 'review-content', 'mail-status', 'edit', 'send', 'event-details', 'preview-notice']) body.append(make('div', id));
  body.append(form);
  const win = { addEventListener(k, fn) { const set = listeners.get(k) || new Set(); set.add(fn); listeners.set(k, set); }, removeEventListener(k, fn) { listeners.get(k)?.delete(fn); } };
  const document = { body, documentElement: { dataset: { preview: String(preview) } }, createElement: tag => make(tag), createTextNode: text => ({ textContent: text }), getElementById: id => ids.get(id) || null, querySelector: () => form, querySelectorAll: () => steps };
  const c = vm.createContext({ window: win, document, crypto, URLSearchParams, setTimeout, clearTimeout, history: { replaceState() {} }, location: { hash: '#token=' + 'a'.repeat(64), pathname: '/khb2027/judges/', search: '', origin: 'http://localhost:8766' } });
  vm.runInContext(schema, c); win.JudgeForm = c.JudgeForm;
  const code = preview ? fs.readFileSync(path.join(__dirname, 'preview.html'), 'utf8').match(/<script>\n([\s\S]*?)\n<\/script>/)[1] : fs.readFileSync(path.join(__dirname, 'form.js'), 'utf8').replace("import { JUDGE_GAS_URL } from './config.js';", "const JUDGE_GAS_URL = 'https://script.google.com/test';");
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

test('standalone preview runs without backend or modules, supports branches and never sends', async () => {
  const html = fs.readFileSync(path.join(__dirname, 'preview.html'), 'utf8');
  assert.ok(html.includes('data-preview="true"'));
  assert.equal(/<script[^>]+src=|type="module"|<link[^>]+rel="stylesheet"|@import/.test(html), false);
  const ui = await frontend({ preview: true });
  assert.equal(ui.form.hidden, false); assert.equal(ui.ids.get('preview-notice').hidden, false);
  assert.equal(ui.requests.length, 0);
  ui.fill({ ...base(), transport_arrangement: 'host', accommodation_arrangement: 'host' });
  for (const id of ['dietary_requirements', 'outbound_date', 'return_date', 'checkin_date']) assert.equal(ui.ids.get('field-' + id).hidden, false, id);
  assert.equal(ui.ids.has('field-shuttle_preference'), false);
  assert.equal(ui.ids.get('affiliation').tagName, 'input');
  assert.equal(ui.ids.get('phone').placeholder, '例）090-1234-5678');
  const profileReference = ui.ids.get('profile-note').children.find(n => n.tagName === 'a');
  assert.equal(profileReference.href, 'https://ksluweb.github.io/khb2026/index.html#entry');
  assert.equal(profileReference.target, '_blank');
  for (const name of ['outbound_transport', 'return_transport']) {
    const f = rules.all.find(f => f.name === name); assert.equal(f.type, 'text'); assert.equal(f.required, false);
  }
  assert.equal(vm.runInContext("controls.get('judge_name').necessity.textContent", ui.c), '*');
  assert.equal(vm.runInContext("controls.get('affiliation').necessity.hidden", ui.c), true);
  assert.ok(rules.sections.find(s => s.title === '宿泊先の手配').note.includes('前泊・後泊各1泊'));
  assert.equal(ui.ids.has('field-self_transport_methods'), false);
  for (const name of ['self_transport_origin', 'arrival_date', 'arrival_time', 'departure_date', 'departure_time']) assert.equal(ui.ids.has('field-' + name), false);
  assert.equal(rules.sections.some(s => s.title === '現地での滞在予定'), false);
  for (const name of ['transport_receipt_ack', 'accommodation_receipt_ack']) assert.ok(rules.all.find(f => f.name === name).note.includes('領収書の宛名は「関西俳句バトル実行委員会」'));
  assert.ok(rules.sections.find(s => s.title === '交通機関の手配').note.includes('差額をご本人にご負担'));
  assert.equal(ui.ids.has('field-breakfast_preference'), false);
  assert.ok(rules.sections.find(s => s.title === '交通機関の手配').note.includes('普通席相当でのご用意またはお支払い'));
  const hostGuidance = ui.ids.get('field-checkin_date').children[0];
  const selfGuidance = ui.ids.get('field-self_checkin_date').children[0];
  assert.equal(hostGuidance.children[0].textContent, '主催者による宿泊手配の場合');
  assert.ok(hostGuidance.children[2].textContent.includes('お一人様1室'));
  assert.ok(selfGuidance.children[1].textContent.includes('15,000円（税込・宿泊税等を含む）'));
  assert.ok(selfGuidance.children[2].textContent.includes('ご予約前'));
  assert.ok(selfGuidance.children[3].textContent.includes('ご本人のご負担'));
  assert.equal(ui.ids.get('field-self_checkin_date').hidden, true);
  ui.fill({ accommodation_arrangement: 'self' });
  assert.equal(ui.ids.get('field-self_checkin_date').hidden, false);
  assert.equal(ui.ids.get('field-checkin_date').hidden, true);
  ui.form.handlers.submit({ preventDefault() {} }); assert.equal(ui.ids.get('errors').hidden, false);
  ui.fill(base()); ui.form.handlers.submit({ preventDefault() {} });
  assert.equal(ui.ids.get('review').hidden, false); assert.equal(ui.ids.get('send').disabled, true);
  await ui.ids.get('send').onclick(); assert.equal(ui.requests.length, 0);
  await assert.rejects(vm.runInContext("rpc('submit', {})", ui.c), /プレビューでは通信/);
  ui.ids.get('edit').onclick(); assert.equal(ui.form.hidden, false);
});
