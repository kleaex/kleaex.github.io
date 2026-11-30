// 自動生成: 直接編集しないでください。node khb2027/judges/build.cjs で再生成します。
/* 質問・文言・入力チェックの編集元。GAS用の同じルールは自動生成します。 */
(function (root) {
  'use strict';
  const opt = (...pairs) => pairs.map(([value, label]) => ({ value, label }));
  const arrangement = opt(['host', '主催者による手配を希望する'], ['self', 'ご自身で手配する']);
  const any = ['any', '特に希望なし'];
  const host = d => d.transport_arrangement === 'host';
  const hotelHost = d => d.accommodation_arrangement === 'host';
  const hotelSelf = d => d.accommodation_arrangement === 'self';
  const hotelNeeded = d => hotelHost(d) || hotelSelf(d);
  const sections = [];
  let fields;
  function section(title, note = '') { fields = []; sections.push({ title, note, fields }); }
  function field(name, label, type = 'text', required = false, extras = {}) {
    fields.push({ name, label, type, required, max: type === 'textarea' ? 4000 : 200, ...extras });
  }
  section('基本情報');
  field('judge_name', 'お名前', 'text', true, { autocomplete: 'name', max: 100 });
  field('email', 'メールアドレス', 'email', true, { autocomplete: 'email', max: 254 });
  field('affiliation', '所属・結社等', 'text', false, { note: 'Webサイト、パンフレットなどに掲載させていただくほか、当日の審査員紹介でも併せて紹介いたします。', placeholder: '例）「☆☆」代表、「〇〇」主宰、「××」同人、「□□」所属' });
  field('profile', 'プロフィール', 'textarea', true, { note: 'Webサイト、パンフレットなどに掲載させていただくプロフィールをお願いいたします。\nなお、プロフィールは、誤字脱字の訂正など、当方で最低限の校正を行う場合がありますので予めご了承ください。', reference: { label: '昨年大会分', url: 'https://ksluweb.github.io/khb2026/index.html#entry' } });
  field('phone', '当日ご連絡可能な電話番号', 'tel', true, { autocomplete: 'tel', placeholder: '例）09012345678', note: '当日の緊急連絡等に使用いたします。', max: 40 });
  section('昼食について');
  field('dietary_requirements', '昼食に関するご希望・配慮事項', 'textarea', false, { note: '食物アレルギー、宗教上の理由、苦手な食材など、お食事に関して配慮が必要な事項やご希望がございましたら、お知らせください。' });
  section('交通機関の手配', '交通費につきましては、原則として公共交通機関をご利用いただき、その実費をお支払いいたします。\n\n新幹線および飛行機等につきましては、普通席またはエコノミークラス相当でのお支払いとさせていただきたく存じます。グリーン車・ビジネスクラス等をご利用の場合には、差額をご負担いただくこととなりますので、何卒ご容赦くださいますようお願い申し上げます。\n\nご自身で手配いただく場合の詳細につきましては、別途ご案内しております「旅費（交通費・宿泊費）のお渡しに関するご案内」をご確認ください。');
  field('transport_arrangement', '交通機関の手配について、ご希望をお聞かせください。', 'radio', true, { options: opt(['host', '主催者による手配を希望する'], ['self', 'ご自身で手配する（近隣にお住まいの場合を含む）'], ['other', 'その他・相談したい']) });
  ['outbound', 'return'].forEach(side => {
    const title = side === 'outbound' ? '往路' : '復路';
    const when = host;
    field(side + '_date', title + 'の出発日', 'date', true, { when });
    field(side === 'outbound' ? 'outbound_origin' : 'return_destination', title + (side === 'outbound' ? 'の出発地（駅・空港等）' : 'の目的地（駅・空港等）'), 'text', true, { when, placeholder: '例）〇〇駅、〇〇空港など' });
    field(side + '_transport', title + 'の希望交通手段', 'text', false, { when, placeholder: '例）新幹線希望、航空機希望、など' });
    field(side + '_time_preference', title + 'の希望出発・到着時間', 'textarea', false, { when, placeholder: side === 'outbound' ? '例）午前10時以降に出発、前日午後5時までに現地到着を希望、など' : '例）大会終了後すぐに出発を希望、翌日夕方の出発を希望、など' });
  });
  field('seat_preference', '座席のご希望', 'radio', false, { when: host, options: opt(['window', '窓側'], ['aisle', '通路側'], any), note: 'ご希望の旅程をもとに旅程案を作成し、ご確認いただいたうえで手配いたします。空席状況等により、ご希望に添えない場合がございます。' });
  field('transport_notes', 'その他、交通機関の手配に関するご希望', 'textarea', false, { when: host, note: '乗り換え回数、航空会社、利用空港、お荷物、私用を兼ねた旅程など、手配にあたり留意すべき事項がございましたら、ご記入ください。なお、航空券の手配に必要な情報は、後日個別に確認させていただく場合がございます。' });
  field('transport_consultation', '交通機関の手配に関するご希望・ご相談事項', 'textarea', true, { when: d => d.transport_arrangement === 'other' });
  section('宿泊先の手配', '遠方よりお越しの先生方で、宿泊が必要な場合は、ご希望をお聞かせください。\n\nなお、大会当日は10時から10時15分ごろに会場にお集まりいただき、終了は17時30分ごろを予定しております。\n\nご自身で宿泊先を手配される場合は、1名様1泊あたり20,000円（消費税・宿泊税等を含む）を上限として、実費をお支払いいたします。ご自身で手配いただく場合の詳細につきましては、別途ご案内しております「旅費（交通費・宿泊費）のお渡しに関するご案内」をご確認ください。');
  field('accommodation_arrangement', '宿泊先の手配について、ご希望をお聞かせください。', 'radio', true, { options: arrangement.concat(opt(['none', '宿泊不要'], ['other', 'その他・相談したい'])), guidanceByValue: {
    host: { title: '主催者による宿泊手配の場合', paragraphs: ['宿泊先につきましては、京都駅周辺のビジネスホテルを主催者側にて選定・手配いたします。', '客室は原則としてお一人様1室でのご用意となります。'] },
    self: { title: 'ご自身で宿泊先を手配される場合', paragraphs: ['上限額を超える宿泊施設のご利用を予定されている場合は、ご予約前に実行委員会までご相談ください。'] }
  } });
  field('stay_before', '前泊（大会前日の宿泊）の要否', 'radio', true, { when: hotelNeeded, options: opt(['yes', '必要'], ['no', '不要']) });
  field('stay_after', '後泊（大会当日の宿泊）の要否', 'radio', true, { when: hotelNeeded, options: opt(['yes', '必要'], ['no', '不要']), note: '前泊・後泊とも不要の場合は、手配方法で「宿泊不要」をお選びください。それ以外の日程での宿泊をご希望の場合は「その他・相談したい」をお選びください。' });
  field('room_preference', '客室のご希望', 'radio', true, { when: hotelHost, options: opt(['non_smoking', '禁煙室'], ['smoking', '喫煙室'], any) });
  field('accommodation_notes', '宿泊施設に関するその他のご希望', 'textarea', false, { when: hotelHost, note: '宿泊施設や客室設備等に関するご希望がございましたら、以下の欄にご記入ください。なお、空室状況や予算等により、ご希望に添えない場合がございますので、あらかじめご了承ください。' });
  field('self_hotel_name', '宿泊予定施設名', 'text', false, { when: hotelSelf, note: 'すでにお決まりの場合のみ、ご記入ください。' });
  field('accommodation_consultation', '宿泊先の手配に関するご希望・ご相談事項', 'textarea', true, { when: d => d.accommodation_arrangement === 'other' });
  section('その他のご希望');
  field('private_itinerary', '私用を兼ねた旅程について', 'radio', true, { options: opt(['no', '特になし'], ['yes', '私用を兼ねた旅程・延泊等のご予定がある'], ['undecided', '未定']), note: '私用を兼ねたご移動や延泊等をご予定の場合は、旅費のお取り扱いについて事前にご相談させていただけますと幸いです。\n\nなお、私用による延泊や宿泊に付随する個人的なサービス等に係る費用は、旅費のお渡しの対象とならない場合がございますので、あらかじめご了承ください。' });
  field('private_itinerary_notes', '私用を兼ねた旅程の詳細', 'textarea', true, { when: d => d.private_itinerary === 'yes', note: 'ご希望の日程や旅程等について、お聞かせください。' });
  field('additional_notes', 'その他のご希望・ご連絡事項', 'textarea', false, { note: 'その他、ご不明な点やご希望、ご連絡事項等がございましたら、本欄にてお知らせください。' });
  section('要項・ご連絡事項の確認');
  field('terms_ack', '開催要項・ご案内文書の確認', 'check', true, { checkLabel: '内容を確認しました。', note: '開催要項、詳細要項および審査員の先生方へのご案内文書について、ご確認をお願いいたします。' });
  field('contact_ack', 'ご連絡について', 'check', true, { checkLabel: '確認しました。', note: 'ご不明な点やご予定の変更等がございましたら、年末年始期間中も含め、どうぞご遠慮なく関西文芸交流会 関西俳句バトル担当（klea.ex+khb@gmail.com）までご連絡ください。\n\nなお、昨年大会から連絡先が変更となっておりますので、ご留意いただけますと幸いです。' });
  const all = sections.flatMap(s => s.fields);
  const visible = (f, d, c = {}) => !f.when || f.when(d, c);
  const required = (f, d) => typeof f.required === 'function' ? f.required(d) : f.required;
  function clean(input, config = {}) {
    const normalized = {};
    all.forEach(f => {
      const v = input[f.name];
      normalized[f.name] = f.type === 'multi' ? (Array.isArray(v) ? [...new Set(v.map(String))] : []) : f.type === 'check' ? v === true : typeof v === 'string' ? v.trim().replace(/\r\n?/g, '\n') : '';
    });
    return Object.fromEntries(all.filter(f => visible(f, normalized, config)).map(f => [f.name, normalized[f.name]]));
  }
  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s; }
  function nights(d) { return hotelNeeded(d) ? Number(d.stay_before === 'yes') + Number(d.stay_after === 'yes') : 0; }
  function validate(input, config = {}) {
    const d = clean(input, config), errors = [];
    all.filter(f => visible(f, d, config)).forEach(f => {
      const v = d[f.name];
      const fail = message => errors.push({ name: f.name, message: f.label + '：' + message });
      if (required(f, d) && (!v || (Array.isArray(v) && !v.length))) { fail('入力・選択してください。'); return; }
      if (!v || (Array.isArray(v) && !v.length)) return;
      if (typeof v === 'string' && v.length > f.max) fail(f.max + '文字以内で入力してください。');
      if (f.options && (Array.isArray(v) ? v : [v]).some(x => !f.options.some(o => o.value === x))) fail('選択肢を確認してください。');
      if (f.type === 'email' && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)) fail('メールアドレスを確認してください。');
      if (f.type === 'tel') {
        const digits = v.normalize('NFKC').replace(/[\s()‐‑‒–—―−ー-]/g, '');
        if (!/^0\d{9,10}$/.test(digits) && !/^\+[1-9]\d{7,14}$/.test(digits)) fail('電話番号を確認してください。例：09012345678（海外の番号は国番号を含めて + から入力してください）。');
      }
      if (f.type === 'date' && !validDate(v)) fail('日付を確認してください。');
      if (f.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail('時刻を確認してください。');
    });
    [['outbound_date', 'return_date', false]].forEach(([start, end, strict]) => {
      if (d[start] && d[end] && (strict ? d[end] <= d[start] : d[end] < d[start])) errors.push({ name: end, message: all.find(f => f.name === end).label + 'の日付の前後関係を確認してください。' });
    });
    if (hotelNeeded(d) && d.stay_before === 'no' && d.stay_after === 'no') errors.push({ name: 'stay_before', message: '前泊・後泊とも不要の場合は、手配方法で「宿泊不要」をお選びください。' });
    return errors;
  }
  function display(f, v) {
    if (f.type === 'check') return v ? f.checkLabel : '';
    if (f.options) return (Array.isArray(v) ? v : [v]).map(x => (f.options.find(o => o.value === x) || {}).label || '').join('、');
    return v;
  }
  root.JudgeForm = { sections, all, visible, required, clean, validate, nights, display };
})(typeof globalThis !== 'undefined' ? globalThis : this);

/** 受付・保存・メール処理の編集元。build.cjs が共通ルールと結合して judges.gs を生成する。 */
function judgeResponseHeaders_() { return ['response_id', 'judge_id'].concat(JudgeForm.all.map(f => f.name), ['accommodation_nights', 'submitted_at', 'updated_at', 'terms_ack_at', 'contact_ack_at', 'mail_status']); }
const JUDGE_MANAGEMENT_HEADERS = ['judge_id', 'transport_status', 'accommodation_status', 'itinerary_confirmed', 'transport_booking_reference', 'accommodation_booking_reference', 'transport_cost', 'accommodation_cost', 'receipt_status', 'reimbursement_status', 'assigned_staff', 'internal_notes', 'updated_at'];

function judgeBook_() {
  const id = PropertiesService.getScriptProperties().getProperty('JUDGE_SPREADSHEET_ID');
  if (!id) throw new Error('Storage is not configured');
  return SpreadsheetApp.openById(id);
}
function judgeSheet_(name, headers) {
  const sheet = judgeBook_().getSheetByName(name);
  judgeValidateSheet_(sheet, name, headers);
  return sheet;
}
function judgeValidateSheet_(sheet, name, headers) {
  if (!sheet) throw new Error('シート「' + name + '」が見つかりません。setupJudgeRegistration を実行してください。');
  const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  const mismatch = headers.findIndex((header, i) => actual[i] !== header);
  if (mismatch !== -1) throw new Error('シート「' + name + '」の見出しが一致しません（' + (mismatch + 1) + '列目は「' + headers[mismatch] + '」が必要です）。既存データは上書きしていません。シートを削除せず、列構成を確認してください。');
}
function judgeRows_(sheet, headers) {
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues().map((row, i) => Object.assign({ _row: i + 2 }, Object.fromEntries(headers.map((key, j) => [key, row[j]]))));
}
function judgeCell_(value) {
  const text = Array.isArray(value) ? JSON.stringify(value) : value == null ? '' : String(value);
  return /^[\s\u0000-\u001f]*[=+@-]/.test(text) ? "'" + text : text;
}
function judgeWrite_(sheet, headers, row, at) {
  const values = headers.map(h => row[h] instanceof Date ? row[h] : judgeCell_(row[h]));
  sheet.getRange(at || sheet.getLastRow() + 1, 1, 1, headers.length).setValues([values]);
}
function judgeConfig_() {
  const rows = judgeRows_(judgeSheet_('Config', ['key', 'value']), ['key', 'value']);
  const config = Object.fromEntries(rows.map(r => [r.key, String(r.value)]));
  config.form_open = config.form_open === 'true';
  return config;
}
function judgeClosed_(config) {
  if (!config.form_open) return true;
  if (config.response_deadline && (!Number.isFinite(Date.parse(config.response_deadline)) || Date.now() > Date.parse(config.response_deadline))) return true;
  return false;
}
function judgeExisting_(judgeId) {
  return judgeRows_(judgeSheet_('Responses', judgeResponseHeaders_()), judgeResponseHeaders_()).find(r => r.judge_id === judgeId);
}
function judgeEmailKey_(value) { return String(value || '').replace(/^'/, '').trim().toLowerCase(); }
function judgeDigest_(value) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
function judgeEditKey_(email) { return 'JUDGE_EDIT_' + judgeDigest_(judgeEmailKey_(email)); }
function judgeEditCodeHash_(challengeId, code) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('JUDGE_EDIT_SECRET');
  if (!secret) { secret = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('JUDGE_EDIT_SECRET', secret); }
  return judgeDigest_(secret + '|' + challengeId + '|' + code);
}
function judgeRequestEditCode_(input) {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  const props = PropertiesService.getScriptProperties();
  let state, key, recipient;
  try {
    const config = judgeConfig_();
    if (judgeClosed_(config)) return { ok: false, message: '現在、登録を受け付けておりません。' };
    if (JudgeForm.validate(input, config).length) return { ok: false, message: '入力内容を確認してください。' };
    const data = JudgeForm.clean(input, config);
    const existing = judgeRows_(judgeSheet_('Responses', judgeResponseHeaders_()), judgeResponseHeaders_()).find(row => judgeEmailKey_(row.email) === judgeEmailKey_(data.email));
    if (!existing || input.expectedVersion !== existing.response_id) return { ok: false, message: '登録内容が更新されています。確認画面に戻り、もう一度送信してください。' };
    key = judgeEditKey_(existing.email);
    const previous = JSON.parse(props.getProperty(key) || '{}');
    const now = Date.now(), day = Utilities.formatDate(new Date(now), 'Asia/Tokyo', 'yyyy-MM-dd');
    if (previous.sentAt && now - previous.sentAt < 60000) return { ok: false, message: '確認コードの再送は、前回の送信から60秒後にお試しください。' };
    const sentToday = previous.day === day ? Number(previous.sentToday || 0) : 0;
    const globalQuota = JSON.parse(props.getProperty('JUDGE_EDIT_MAIL_QUOTA') || '{}');
    const totalToday = globalQuota.day === day ? Number(globalQuota.count || 0) : 0;
    if (sentToday >= 10 || totalToday >= 50) return { ok: false, message: '本日の確認コード送信上限に達しました。実行委員会までご連絡ください。' };
    const challengeId = Utilities.getUuid();
    const code = String(parseInt(judgeDigest_(Utilities.getUuid()).slice(0, 12), 16) % 1000000).padStart(6, '0');
    state = { challengeId, codeHash: judgeEditCodeHash_(challengeId, code), version: existing.response_id, payloadHash: judgeDigest_(JSON.stringify(data)), expiresAt: now + 600000, attempts: 0, sentAt: now, day, sentToday: sentToday + 1 };
    props.setProperty(key, JSON.stringify(state));
    props.setProperty('JUDGE_EDIT_MAIL_QUOTA', JSON.stringify({ day, count: totalToday + 1 }));
    recipient = String(existing.email).replace(/^'/, '');
    // The plaintext code exists only until the message is sent, never in properties or logs.
    state.plainCode = code;
  } finally { lock.releaseLock(); }
  try {
    GmailApp.sendEmail(recipient, '【関西俳句バトル2027】登録内容変更の確認コード', '審査員登録フォームの変更用確認コードは次のとおりです。\n\n' + state.plainCode + '\n\n10分以内にフォームへ入力してください。\nこのメールにお心当たりがない場合は、コードを入力せず、このメールを破棄してください。\n\n関西文芸交流会・関西俳句バトル実行委員会\nklea.ex+khb@gmail.com', { from: 'klea.ex+autoreply@gmail.com', replyTo: 'klea.ex+khb@gmail.com', name: '関西文芸交流会・関西俳句バトル実行委員会' });
  } catch (error) {
    const cleanupLock = LockService.getScriptLock(); cleanupLock.waitLock(30000);
    try {
      const current = JSON.parse(props.getProperty(key) || '{}');
      if (current.challengeId === state.challengeId) { current.codeHash = ''; props.setProperty(key, JSON.stringify(current)); }
    } finally { cleanupLock.releaseLock(); }
    return { ok: false, message: '確認メールを送信できませんでした。60秒後に再送するか、実行委員会までご連絡ください。' };
  }
  return { ok: true, challengeId: state.challengeId, message: 'ご登録のメールアドレスへ確認コードを送信しました。10分以内に入力してください。' };
}
function judgeArchive_(row) {
  const headers = ['archived_at'].concat(judgeResponseHeaders_());
  const book = judgeBook_();
  let sheet = book.getSheetByName('ResponsesHistory');
  if (!sheet) { sheet = book.insertSheet('ResponsesHistory'); sheet.getRange(1, 1, 1, headers.length).setValues([headers]); sheet.setFrozenRows(1); SpreadsheetApp.flush(); }
  judgeValidateSheet_(sheet, 'ResponsesHistory', headers);
  if (!judgeRows_(sheet, headers).some(r => r.response_id === row.response_id)) judgeWrite_(sheet, headers, { ...row, archived_at: new Date() });
}
function judgeReceipt_(saved, config, overwritten = false) {
  const eventName = String(config.event_name || '関西俳句バトル2027').replace(/[\r\n]/g, ' ');
  const subjectName = String(saved.judge_name).replace(/[\r\n]/g, ' ');
  const answers = JudgeForm.clean(saved, config);
  const summary = [];
  JudgeForm.sections.forEach(section => {
    const fields = section.fields.filter(field => Object.prototype.hasOwnProperty.call(answers, field.name));
    if (!fields.length) return;
    const lines = ['【' + section.title + '】'];
    if (fields.some(field => field.name === 'judge_name')) lines.push('種別：審査員');
    fields.forEach(field => {
      const value = JudgeForm.display(field, answers[field.name]) || '（未記入）';
      lines.push(field.label + '：' + (field.type === 'textarea' ? '\n' : '') + value);
    });
    if (fields.some(field => field.name === 'stay_after') && JudgeForm.nights(answers) > 0) lines.push('宿泊数：' + JudgeForm.nights(answers) + '泊');
    summary.push(lines.join('\n'));
  });
  const paragraphs = [
    saved.judge_name + '　様',
    '「' + eventName + '」審査員登録フォームの' + (overwritten ? '変更を受け付けました。' : '送信、ありがとうございます。') + '\n以下の情報に誤りがないかご確認ください。誤りや変更がございましたら、同じメールアドレスでフォームを再送することで修正いただけます。',
    'また、内容に関するご質問やご予定の変更等がございましたら、年末年始期間中でも、できるだけ早くご連絡くださいますようお願いいたします。なお、昨年大会から連絡先が変更となっておりますので、ご留意ください。',
  ];
  const arrangements = [];
  if (saved.transport_arrangement === 'host') arrangements.push('交通手段');
  if (saved.accommodation_arrangement === 'host') arrangements.push('宿泊');
  if (arrangements.length) paragraphs.push(arrangements.join('・') + 'については、いただいた内容をもとに、調整を進めさせていただきます。手配内容の詳細は、改めてご案内いたします。');
  paragraphs.push(
    '「' + eventName + '」にご協力いただき、ありがとうございます。当日は、どうぞよろしくお願いいたします。',
    '---フォーム回答内容---\n\n' + summary.join('\n\n'),
    'フォーム送信日時：' + Utilities.formatDate(saved.updated_at || saved.submitted_at, 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss') + '（日本時間）',
    '---\n関西文芸交流会・関西俳句バトル実行委員会\nklea.ex+khb@gmail.com'
  );
  return {
    to: saved.email,
    subject: '【自動返信】' + subjectName + '様　「' + eventName + '」審査員登録フォーム　' + (overwritten ? '登録内容変更のお知らせ' : '登録のお知らせ'),
    body: paragraphs.join('\n\n'),
    options: { from: 'klea.ex+autoreply@gmail.com', cc: 'klea.ex+khb@gmail.com', replyTo: 'klea.ex+khb@gmail.com', name: '関西文芸交流会・関西俳句バトル実行委員会' },
  };
}
/** Run in the editor to authorize Gmail and check the configured sender; sends no mail. */
function checkJudgeMailSender() {
  if (!GmailApp.getAliases().includes('klea.ex+autoreply@gmail.com')) throw new Error('GAS実行アカウントのGmailで、klea.ex+autoreply@gmail.com を送信元エイリアスとして追加・承認してください。');
  return '差出人の設定を確認しました。メールは送信していません。';
}
function doPost(e) {
  const p = e && e.parameter || {};
  const action = String(p.action || '');
  const origin = String(p.replyOrigin || '');
  const allowed = (PropertiesService.getScriptProperties().getProperty('JUDGE_ALLOWED_ORIGINS') || 'https://kleaex.github.io').split(',').map(s => s.trim());
  if (!allowed.includes(origin) || !/^https?:\/\/[^/]+$/.test(origin)) return HtmlService.createHtmlOutput('アクセスできません。');
  let result;
  try {
    if (!/^[a-f0-9-]{36}$/.test(String(p.requestId || '')) || !['load', 'submit', 'request-edit-code'].includes(action)) throw new Error('Invalid request');
    if (action === 'load') {
      const config = judgeConfig_();
      const publicKeys = ['event_name', 'event_date', 'venue_name', 'venue_address', 'assembly_time', 'event_end_time', 'response_deadline', 'organizer_name'];
      result = judgeClosed_(config) ? { ok: false, message: '現在、登録を受け付けておりません。担当までお問い合わせください。' } : { ok: true, config: Object.fromEntries(publicKeys.filter(key => key in config).map(key => [key, config[key]])) };
    } else {
      if (String(p.payload || '').length > 100000) throw new Error('Payload too large');
      const input = JSON.parse(p.payload || '{}');
      result = action === 'request-edit-code' ? judgeRequestEditCode_(input) : judgeSubmit_(input);
    }
  } catch (error) {
    // Do not log request payloads, allergy details, or exception messages.
    result = { ok: false, message: '処理を完了できませんでした。入力内容は保持されています。時間をおいて再度お試しください。' };
  }
  const message = { ...result, source: 'khb2027-judges', action, requestId: String(p.requestId || '') };
  const json = JSON.stringify(message).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' + json + ',' + JSON.stringify(origin) + ');</script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function judgeSubmit_(input) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let saved, config, overwritten = false;
  try {
    // Validate and check duplicates inside the write lock. No roster or invitation is required.
    config = judgeConfig_();
    if (judgeClosed_(config)) return { ok: false, message: '現在、登録を受け付けておりません。担当までお問い合わせください。' };
    const errors = JudgeForm.validate(input, config);
    if (errors.length) return { ok: false, message: errors.map(e => e.message).join('\n') };
    const data = JudgeForm.clean(input, config);
    const responses = judgeSheet_('Responses', judgeResponseHeaders_());
    const existing = judgeRows_(responses, judgeResponseHeaders_()).find(row => judgeEmailKey_(row.email) === judgeEmailKey_(data.email));
    if (existing) {
      const identical = JudgeForm.all.every(f => String(existing[f.name] == null ? '' : existing[f.name]) === judgeCell_(data[f.name]));
      if (identical) return { ok: true, submitted: true, mailSent: existing.mail_status === 'sent' ? true : existing.mail_status === 'failed' ? false : null };
      if (input.overwrite !== true) return { ok: true, requiresOverwrite: true, version: existing.response_id };
      const props = PropertiesService.getScriptProperties(), key = judgeEditKey_(existing.email);
      const state = JSON.parse(props.getProperty(key) || '{}');
      if (!state.codeHash || state.expiresAt <= Date.now() || state.attempts >= 5 || state.challengeId !== input.challengeId || state.version !== existing.response_id || input.expectedVersion !== existing.response_id || state.payloadHash !== judgeDigest_(JSON.stringify(data))) return { ok: false, message: '確認コードが無効・期限切れ、または登録内容が更新されています。確認画面からもう一度お試しください。' };
      if (!/^\d{6}$/.test(String(input.code || '')) || state.codeHash !== judgeEditCodeHash_(state.challengeId, String(input.code))) {
        state.attempts++; props.setProperty(key, JSON.stringify(state));
        return { ok: false, message: state.attempts >= 5 ? '確認コードの誤入力が5回に達しました。コードを再送してください。' : '確認コードが一致しません。' };
      }
      judgeArchive_(existing);
      overwritten = true;
    }
    const now = new Date();
    saved = { ...data, judge_id: existing ? existing.judge_id : Utilities.getUuid(), response_id: Utilities.getUuid(), submitted_at: existing ? existing.submitted_at : now, updated_at: now, terms_ack_at: now, contact_ack_at: now, mail_status: 'pending' };
    saved.accommodation_nights = ['host', 'self'].includes(saved.accommodation_arrangement) ? JudgeForm.nights(saved) : '';
    // Responses is authoritative. Related sheets may be repaired without saving twice.
    judgeWrite_(responses, judgeResponseHeaders_(), saved, existing && existing._row);
    SpreadsheetApp.flush();
    if (overwritten) {
      try {
        const key = judgeEditKey_(saved.email), props = PropertiesService.getScriptProperties();
        const state = JSON.parse(props.getProperty(key) || '{}'); state.codeHash = ''; props.setProperty(key, JSON.stringify(state));
      } catch (error) { /* The rotated response version already invalidates the old code. */ }
    }
    try {
      const sheet = judgeSheet_('Management', JUDGE_MANAGEMENT_HEADERS);
      if (!judgeRows_(sheet, JUDGE_MANAGEMENT_HEADERS).some(r => r.judge_id === saved.judge_id)) judgeWrite_(sheet, JUDGE_MANAGEMENT_HEADERS, { judge_id: saved.judge_id, transport_status: '未対応', accommodation_status: saved.accommodation_arrangement === 'none' ? '対応不要' : '未対応', updated_at: now });
      SpreadsheetApp.flush();
    } catch (error) { /* The accepted response remains the source of truth. */ }
  } finally { lock.releaseLock(); }
  let mailSent = false;
  try {
    const mail = judgeReceipt_(saved, config, overwritten);
    GmailApp.sendEmail(mail.to, mail.subject, mail.body, mail.options);
    mailSent = true;
  } catch (error) { /* Receipt failures do not invalidate accepted registrations. */ }
  const mailLock = LockService.getScriptLock();
  try {
    mailLock.waitLock(30000);
    const row = judgeExisting_(saved.judge_id);
    if (row && row.response_id === saved.response_id) {
      const sheet = judgeSheet_('Responses', judgeResponseHeaders_());
      sheet.getRange(row._row, judgeResponseHeaders_().indexOf('mail_status') + 1).setValue(mailSent ? 'sent' : 'failed');
      SpreadsheetApp.flush();
    }
  } catch (error) { /* pending indicates that delivery needs operator verification. */ }
  finally { if (mailLock.hasLock()) mailLock.releaseLock(); }
  return { ok: true, submitted: true, mailSent, overwritten };
}

/** Run from the spreadsheet-bound editor. Data rows are never overwritten. */
function setupJudgeRegistration() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('JUDGE_SPREADSHEET_ID', book.getId());
  [['Responses', judgeResponseHeaders_()], ['Management', JUDGE_MANAGEMENT_HEADERS], ['Config', ['key', 'value']]].forEach(([name, headers]) => {
    const sheet = book.getSheetByName(name) || book.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 1) {
      // Only recognized, header-only tables can be updated automatically.
      const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
      if (actual[0] === headers[0] && actual[1] === headers[1] && JSON.stringify(actual) !== JSON.stringify(headers)) {
        sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      }
    }
    SpreadsheetApp.flush();
    // Validate the same sheet handle used for initialization, rather than reopening the book.
    judgeValidateSheet_(sheet, name, headers);
  });
  const config = book.getSheetByName('Config');
  if (config.getLastRow() === 1) {
    const defaults = { event_name: '関西俳句バトル2027', event_date: '2027年1月11日（月・祝）', venue_name: '京都市下京青少年活動センター', venue_address: '', assembly_time: '', event_end_time: '', response_deadline: '', organizer_name: '関西文芸交流会', contact_email: 'klea.ex+khb@gmail.com', receipt_addressee: '', receipt_guidance: '', meals_available: 'true', form_open: 'false', timezone: 'Asia/Tokyo' };
    config.getRange(2, 1, Object.keys(defaults).length, 2).setNumberFormat('@').setValues(Object.entries(defaults));
  }
}
