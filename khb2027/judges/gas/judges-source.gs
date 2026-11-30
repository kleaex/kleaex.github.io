/** 保存・認証・メール処理の編集元。build.cjs が共通ルールと結合して judges.gs を生成する。 */
const JUDGE_HEADERS = ['judge_id', 'judge_name', 'affiliation', 'email', 'access_token_hash', 'response_status', 'responded_at'];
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
function judgeHash_(token) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token, Utilities.Charset.UTF_8).map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join(''); }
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
function judgeAuthenticate_(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const matches = judgeRows_(judgeSheet_('Judges', JUDGE_HEADERS), JUDGE_HEADERS).filter(j => j.access_token_hash === judgeHash_(token));
  return matches.length === 1 && matches[0].judge_id ? matches[0] : null;
}
function judgeExisting_(judgeId) {
  return judgeRows_(judgeSheet_('Responses', judgeResponseHeaders_()), judgeResponseHeaders_()).find(r => r.judge_id === judgeId);
}
function doPost(e) {
  const p = e && e.parameter || {};
  const action = String(p.action || '');
  const origin = String(p.replyOrigin || '');
  const allowed = (PropertiesService.getScriptProperties().getProperty('JUDGE_ALLOWED_ORIGINS') || 'https://kleaex.github.io').split(',').map(s => s.trim());
  if (!allowed.includes(origin) || !/^https?:\/\/[^/]+$/.test(origin)) return HtmlService.createHtmlOutput('アクセスできません。');
  let result;
  try {
    if (!/^[a-f0-9-]{36}$/.test(String(p.requestId || '')) || !['load', 'submit'].includes(action)) throw new Error('Invalid request');
    const judge = judgeAuthenticate_(String(p.token || ''));
    if (!judge) result = { ok: false, message: '登録用URLを確認できません。担当までお問い合わせください。' };
    else if (action === 'load') {
      const existing = judgeExisting_(judge.judge_id);
      if (existing) result = { ok: true, submitted: true, mailSent: existing.mail_status === 'sent' ? true : existing.mail_status === 'failed' ? false : null };
      else {
        const config = judgeConfig_();
        result = judgeClosed_(config) ? { ok: false, message: '現在、登録を受け付けておりません。担当までお問い合わせください。' } : { ok: true, config, judge: { judge_name: judge.judge_name, affiliation: judge.affiliation, email: judge.email } };
      }
    } else {
      if (String(p.payload || '').length > 100000) throw new Error('Payload too large');
      result = judgeSubmit_(String(p.token), JSON.parse(p.payload || '{}'));
    }
  } catch (error) {
    // Do not log request payloads, tokens, allergy details, or exception messages.
    result = { ok: false, message: '処理を完了できませんでした。入力内容は保持されています。時間をおいて再度お試しください。' };
  }
  const message = { ...result, source: 'khb2027-judges', action, requestId: String(p.requestId || '') };
  const json = JSON.stringify(message).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' + json + ',' + JSON.stringify(origin) + ');</script>').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}
function judgeSubmit_(token, input) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let saved, config;
  try {
    // Re-read identity, reception settings, and response state inside the write lock.
    const judge = judgeAuthenticate_(token);
    if (!judge) return { ok: false, message: '登録用URLを確認できません。' };
    const existing = judgeExisting_(judge.judge_id);
    if (existing) return { ok: true, submitted: true, mailSent: existing.mail_status === 'sent' ? true : existing.mail_status === 'failed' ? false : null };
    config = judgeConfig_();
    if (judgeClosed_(config)) return { ok: false, message: '現在、登録を受け付けておりません。担当までお問い合わせください。' };
    const errors = JudgeForm.validate(input, config);
    if (errors.length) return { ok: false, message: errors.map(e => e.message).join('\n') };
    const now = new Date();
    saved = { ...JudgeForm.clean(input, config), judge_id: judge.judge_id, response_id: Utilities.getUuid(), submitted_at: now, updated_at: now, terms_ack_at: now, contact_ack_at: now, mail_status: 'pending' };
    saved.accommodation_nights = ['host', 'self'].includes(saved.accommodation_arrangement) ? JudgeForm.nights(saved) : '';
    // Responses is authoritative. Related sheets may be repaired without saving twice.
    judgeWrite_(judgeSheet_('Responses', judgeResponseHeaders_()), judgeResponseHeaders_(), saved);
    SpreadsheetApp.flush();
    try {
      const updated = { ...judge, response_status: '回答済み', responded_at: now };
      judgeWrite_(judgeSheet_('Judges', JUDGE_HEADERS), JUDGE_HEADERS, updated, judge._row);
      const sheet = judgeSheet_('Management', JUDGE_MANAGEMENT_HEADERS);
      if (!judgeRows_(sheet, JUDGE_MANAGEMENT_HEADERS).some(r => r.judge_id === judge.judge_id)) judgeWrite_(sheet, JUDGE_MANAGEMENT_HEADERS, { judge_id: judge.judge_id, transport_status: '未対応', accommodation_status: saved.accommodation_arrangement === 'none' ? '対応不要' : '未対応', updated_at: now });
      SpreadsheetApp.flush();
    } catch (error) { /* The accepted response remains the source of truth. */ }
  } finally { lock.releaseLock(); }
  let mailSent = false;
  try {
    const eventName = config.event_name || '関西俳句バトル2027';
    const body = saved.judge_name + ' 様\n\n審査員登録フォームへのご回答を受け付けました。\n\nいただいた内容をもとに、ご紹介情報の準備と交通・宿泊等の調整を進めさせていただきます。手配内容の詳細は、改めてご案内いたします。\n\n変更やご質問がございましたら、年末年始期間中でも下記担当までご連絡ください。昨年大会から連絡先が変更となっていますのでご注意ください。\n\n関西文芸交流会 関西俳句バトル担当\nklea.ex+khb@gmail.com\n\n受付日時：' + Utilities.formatDate(saved.submitted_at, 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss') + '（日本時間）';
    MailApp.sendEmail({ to: saved.email, subject: '【' + eventName + '】審査員登録 受付のご案内', body, replyTo: 'klea.ex+khb@gmail.com', name: '関西文芸交流会 関西俳句バトル担当' });
    mailSent = true;
  } catch (error) { /* Receipt failures do not invalidate accepted registrations. */ }
  const mailLock = LockService.getScriptLock();
  try {
    mailLock.waitLock(30000);
    const row = judgeExisting_(saved.judge_id);
    if (row) {
      const sheet = judgeSheet_('Responses', judgeResponseHeaders_());
      sheet.getRange(row._row, judgeResponseHeaders_().indexOf('mail_status') + 1).setValue(mailSent ? 'sent' : 'failed');
      SpreadsheetApp.flush();
    }
  } catch (error) { /* pending indicates that delivery needs operator verification. */ }
  finally { if (mailLock.hasLock()) mailLock.releaseLock(); }
  return { ok: true, submitted: true, mailSent };
}

/** Run from the spreadsheet-bound editor. Data rows are never overwritten. */
function setupJudgeRegistration() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('JUDGE_SPREADSHEET_ID', book.getId());
  [['Judges', JUDGE_HEADERS], ['Responses', judgeResponseHeaders_()], ['Management', JUDGE_MANAGEMENT_HEADERS], ['Config', ['key', 'value']]].forEach(([name, headers]) => {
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

/** Select a populated Judges row. Generate a link for manual distribution; sends no email. */
function issueJudgeInvitation() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (book.getId() !== PropertiesService.getScriptProperties().getProperty('JUDGE_SPREADSHEET_ID')) throw new Error('Wrong spreadsheet');
  const sheet = book.getActiveSheet(), row = sheet.getActiveRange().getRow();
  if (sheet.getName() !== 'Judges' || row < 2) throw new Error('Select a Judges data row');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let url;
  try {
    const judge = judgeRows_(judgeSheet_('Judges', JUDGE_HEADERS), JUDGE_HEADERS).find(j => j._row === row);
    if (!judge || !judge.judge_name || !judge.email || judge.response_status === '回答済み' || (judge.judge_id && judgeExisting_(judge.judge_id))) throw new Error('Name and email required; responded judges cannot be reissued');
    const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
    judge.judge_id = judge.judge_id || Utilities.getUuid();
    if (judgeRows_(sheet, JUDGE_HEADERS).some(j => j._row !== row && j.judge_id === judge.judge_id)) throw new Error('Duplicate judge ID');
    judge.access_token_hash = judgeHash_(token); judge.response_status = '未回答';
    judgeWrite_(sheet, JUDGE_HEADERS, judge, row); SpreadsheetApp.flush();
    const base = PropertiesService.getScriptProperties().getProperty('JUDGE_FORM_URL') || 'https://kleaex.github.io/khb2027/judges/';
    if (!/^https?:\/\/[^\s<>"#]+$/.test(base)) throw new Error('Invalid form URL');
    url = base + '#token=' + token;
  } finally { lock.releaseLock(); }
  const escaped = url.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<p>このURLを対象の審査員に個別にご案内ください。再発行前のURLは無効になります。</p><p style="overflow-wrap:anywhere"><a target="_blank" rel="noreferrer" href="' + escaped + '">' + escaped + '</a></p>').setWidth(600).setHeight(250), '審査員登録用URL');
}
