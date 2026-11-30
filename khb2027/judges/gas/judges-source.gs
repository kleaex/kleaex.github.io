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
