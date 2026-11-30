// BEGIN SHARED RULES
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
// END SHARED RULES

// GAS 接続先。生成ファイルではなく、この値を編集してください。
const JUDGE_GAS_URL = 'https://script.google.com/macros/s/AKfycbwbeXvvyWRTOumpWlcmF18qFjBK-SFwQ1QxluOLy0McOv5e5w3lIiPP606Lp2vjfEer-A/exec';

const rules = window.JudgeForm;
const $ = id => document.getElementById(id);
const form = $('judge-form') || document.querySelector('form');
const status = $('status');
const isPreview = !JUDGE_GAS_URL;
let config = {}, snapshot = null, pending = false, finished = false;
let overwriteVersion = '', overwriteChallenge = '';
let phoneTouched = false;
const controls = new Map();
const copyFields = {
  return_destination: { source: 'outbound_origin', id: 'copy-outbound-origin', description: '往路の出発地をコピー' },
  return_transport: { source: 'outbound_transport', id: 'copy-outbound-transport', description: '往路の希望交通手段をコピー' },
};
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function step(index) {
  document.querySelectorAll('.form-steps li').forEach((li, i) => {
    li.removeAttribute('aria-current');
    if (i === index) li.setAttribute('aria-current', 'step');
    li.classList.toggle('is-complete', i < index);
  });
}
function values() {
  const data = {};
  rules.all.forEach(f => {
    const { inputs } = controls.get(f.name);
    data[f.name] = f.type === 'multi' ? inputs.filter(i => i.checked).map(i => i.value) : f.type === 'check' ? inputs[0].checked : f.type === 'radio' ? (inputs.find(i => i.checked)?.value || '') : inputs[0].value;
  });
  return data;
}
function showPhoneError(data = values()) {
  const error = phoneTouched ? rules.validate(data, config).find(item => item.name === 'phone') : null;
  $('phone-error').textContent = error ? error.message : '';
  $('phone-error').hidden = !error;
  const input = controls.get('phone').inputs[0];
  if (error) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  input.setAttribute('aria-describedby', error ? 'phone-note phone-error' : 'phone-note');
}
function update() {
  const data = values();
  rules.all.forEach(f => {
    const { wrap, inputs, necessity, guidance } = controls.get(f.name);
    const active = rules.visible(f, data, config);
    const required = rules.required(f, data);
    wrap.hidden = !active;
    necessity.textContent = required ? '*' : '';
    necessity.hidden = !required;
    if (required) necessity.setAttribute('aria-label', '必須');
    inputs.forEach(i => {
      i.disabled = !active;
      i.required = active && required && f.type !== 'multi';
    });
    guidance.forEach(g => { g.wrap.hidden = !active || data[f.name] !== g.value; });
  });
  Object.entries(copyFields).forEach(([target, copy]) => {
    $(copy.id).disabled = controls.get(target).wrap.hidden || !data[copy.source].trim();
  });
  const count = rules.nights(data);
  $('nights').hidden = !['host', 'self'].includes(data.accommodation_arrangement);
  $('nights').textContent = count > 0 ? `ご希望の宿泊数：${count}泊` : '';
  const stayError = data.stay_before === 'no' && data.stay_after === 'no'
    ? rules.validate(data, config).find(error => error.name === 'stay_before') : null;
  $('stay-error').textContent = stayError ? stayError.message : '';
  $('stay-error').hidden = !stayError;
  ['stay_before', 'stay_after'].forEach(name => {
    const field = rules.all.find(f => f.name === name);
    const description = [field.note ? name + '-note' : '', stayError ? 'stay-error' : ''].filter(Boolean).join(' ');
    controls.get(name).inputs.forEach(input => {
      if (stayError) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      if (description) input.setAttribute('aria-describedby', description); else input.removeAttribute('aria-describedby');
    });
  });
  showPhoneError(data);
}
function build(prefill) {
  rules.sections.forEach((s, index) => {
    const section = node('section', '', 'form-section');
    const heading = node('div', '', 'section-heading');
    const h = node('h2', s.title); h.id = 'section-' + index;
    section.setAttribute('aria-labelledby', h.id);
    heading.append(node('span', String(index + 1).padStart(2, '0'), 'section-number'), h);
    section.append(heading);
    if (s.note) section.append(node('p', s.note, 'form-note'));
    s.fields.forEach(f => {
      const choice = ['radio', 'multi', 'check'].includes(f.type);
      const wrap = node(choice ? 'fieldset' : 'div', '', 'judge-field');
      wrap.id = 'field-' + f.name;
      const label = node(choice ? 'legend' : 'label', f.label, 'field-label');
      if (!choice) label.htmlFor = f.name;
      const necessity = node('span', '', 'field-necessity'); label.append(necessity); wrap.append(label);
      if (f.note) {
        const note = node('p', f.note, 'form-note'); note.id = f.name + '-note';
        if (f.reference) {
          const link = node('a', f.reference.label);
          link.href = f.reference.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
          note.append(document.createTextNode('\n参考：'), link, document.createTextNode('（別タブで開きます）'));
        }
        wrap.append(note); wrap.setAttribute('aria-describedby', note.id);
      }
      const inputs = [];
      if (choice) {
        (f.type === 'check' ? [{ value: 'true', label: f.checkLabel }] : f.options).forEach((o, i) => {
          const label = node('label', '', 'choice');
          const input = node('input');
          Object.assign(input, { type: f.type === 'radio' ? 'radio' : 'checkbox', name: f.name, value: o.value, id: f.name + '-' + i });
          label.append(input, node('span', o.label)); wrap.append(label); inputs.push(input);
        });
      } else {
        const input = node(f.type === 'textarea' ? 'textarea' : 'input', '', 'haiku');
        Object.assign(input, { name: f.name, id: f.name, maxLength: f.max });
        if (f.type !== 'textarea') input.type = f.type;
        else input.rows = 5;
        if (f.autocomplete) input.autocomplete = f.autocomplete;
        if (f.placeholder) input.placeholder = f.placeholder;
        if (f.note) input.setAttribute('aria-describedby', f.name + '-note');
        input.value = prefill[f.name] || '';
        inputs.push(input); wrap.append(input);
      }
      const guidance = Object.entries(f.guidanceByValue || {}).map(([value, content]) => {
        const aside = node('aside', '', 'notice judge-guidance');
        aside.append(node('h3', content.title));
        content.paragraphs.forEach(text => aside.append(node('p', text)));
        wrap.append(aside);
        return { value, wrap: aside };
      });
      controls.set(f.name, { wrap, inputs, necessity, guidance }); section.append(wrap);
      if (f.name === 'phone') {
        const error = node('p', '', 'field-warning'); error.id = 'phone-error'; error.hidden = true; error.setAttribute('role', 'alert'); wrap.append(error);
        inputs[0].addEventListener('blur', () => { phoneTouched = true; showPhoneError(); });
      }
      const copy = copyFields[f.name];
      if (copy) {
        const button = node('button', '往路と同じ', 'secondary-button copy-button');
        button.id = copy.id; button.type = 'button';
        button.setAttribute('aria-label', copy.description);
        button.onclick = () => {
          if (button.disabled) return;
          inputs[0].value = controls.get(copy.source).inputs[0].value;
          update();
          inputs[0].focus();
        };
        wrap.append(button);
      }
      if (f.name === 'stay_after') {
        const error = node('p', '', 'field-warning'); error.id = 'stay-error'; error.hidden = true; error.setAttribute('role', 'alert'); wrap.append(error);
        const p = node('p', '', 'form-note'); p.id = 'nights'; p.setAttribute('aria-live', 'polite'); section.append(p);
      }
      if (f.name === 'terms_ack') {
        const p = node('p', '', 'form-note');
        const a = node('a', '開催要項・詳細要項（大会ページ）'); a.href = '../index.html#about'; a.target = '_blank'; a.rel = 'noopener';
        p.append(a, document.createTextNode('ならびに、先生方にご案内しております文書をご確認くださいますようお願いいたします。')); section.insertBefore(p, wrap);
      }
    });
    form.insertBefore(section, $('errors').previousElementSibling);
  });
  update();
}
function rpc(action, payload = {}) {
  if (isPreview) return Promise.reject(new Error('プレビューでは通信を行いません。'));
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const iframe = node('iframe'); iframe.name = 'judge-' + id; iframe.hidden = true;
    const request = node('form'); request.hidden = true; request.method = 'post'; request.action = JUDGE_GAS_URL; request.target = iframe.name;
    for (const [name, value] of Object.entries({ action, requestId: id, replyOrigin: location.origin, payload: JSON.stringify(payload) })) {
      const input = node('input'); input.type = 'hidden'; input.name = name; input.value = value; request.append(input);
    }
    let timer;
    function cleanup() { clearTimeout(timer); window.removeEventListener('message', receive); request.remove(); iframe.remove(); }
    function receive(event) {
      const gas = event.origin === 'https://script.google.com' || /^https:\/\/[^/]+\.googleusercontent\.com$/.test(event.origin);
      const data = event.data;
      // GAS responds from its HtmlService inner frame; correlate each request with an unguessable nonce.
      if (!gas || !data || data.source !== 'khb2027-judges' || data.requestId !== id || data.action !== action) return;
      cleanup();
      if (data.ok) resolve(data); else reject(new Error(data.message || '送信できませんでした。'));
    }
    window.addEventListener('message', receive);
    timer = setTimeout(() => { cleanup(); reject(new Error('結果を確認できませんでした。入力内容は保持されています。送信時の場合は同じ内容で再送して受付状況をご確認ください。')); }, 90000);
    document.body.append(iframe, request); request.submit();
  });
}
function complete(result) {
  finished = true;
  if ($('overwrite-dialog').open) $('overwrite-dialog').close();
  $('completion-heading').textContent = result.overwritten ? '登録内容の変更を受け付けました' : '審査員登録を受け付けました';
  form.hidden = true; $('review').hidden = true; $('event-details').hidden = true; $('complete').hidden = false;
  $('mail-status').textContent = result.mailSent === false ? '登録は完了していますが、受付メールを送信できませんでした。再送せず、担当までご連絡ください。' : result.mailSent === true ? 'ご登録のメールアドレスへ受付メールを送信しました。' : '登録済みです。変更がある場合は、担当までご連絡ください。';
  status.textContent = ''; step(2); $('complete').focus();
}
form.addEventListener('input', update);
form.addEventListener('change', update);
form.addEventListener('submit', event => {
  event.preventDefault();
  if (pending || finished) return;
  snapshot = rules.clean(values(), config);
  phoneTouched = true;
  showPhoneError(snapshot);
  const errors = rules.validate(snapshot, config);
  $('errors').replaceChildren(); $('errors').hidden = !errors.length;
  if (errors.length) {
    const list = node('ul');
    errors.forEach(e => { const li = node('li'); const a = node('a', e.message); a.href = '#field-' + e.name; a.onclick = () => controls.get(e.name).inputs[0].focus(); li.append(a); list.append(li); });
    $('errors').append(list); controls.get(errors[0].name).inputs[0].focus(); return;
  }
  $('review-content').replaceChildren();
  rules.sections.forEach(s => {
    const answered = s.fields.filter(f => snapshot[f.name] && (!Array.isArray(snapshot[f.name]) || snapshot[f.name].length));
    if (!answered.length) return;
    const section = node('section', '', 'form-section'); section.append(node('h3', s.title));
    const dl = node('dl', '', 'answer-list');
    answered.forEach(f => dl.append(node('dt', f.label), node('dd', rules.display(f, snapshot[f.name]))));
    if (s.fields.some(f => f.name === 'stay_after') && rules.nights(snapshot) > 0) dl.append(node('dt', '宿泊数'), node('dd', rules.nights(snapshot) + '泊'));
    section.append(dl); $('review-content').append(section);
  });
  form.hidden = true; $('review').hidden = false; status.textContent = ''; step(1);
  $('review').focus({ preventScroll: true });
  $('review').scrollIntoView({ block: 'start', behavior: 'auto' });
});
$('edit').onclick = () => { if (pending) return; $('review').hidden = true; form.hidden = false; status.textContent = ''; step(0); controls.get('judge_name').inputs[0].focus(); };
function lockSending(locked) {
  pending = locked;
  $('send').disabled = locked || isPreview;
  $('edit').disabled = locked;
  $('overwrite-request').disabled = locked;
  $('overwrite-cancel').disabled = locked;
  $('overwrite-confirm').disabled = locked || !overwriteChallenge;
  $('overwrite-code').disabled = locked;
}
$('send').onclick = async () => {
  if (isPreview) { status.textContent = '表示確認用のため、回答は送信・保存されません。'; return; }
  if (pending || finished || !snapshot) return;
  lockSending(true); status.textContent = '送信しています……';
  try {
    const result = await rpc('submit', snapshot);
    if (result.requiresOverwrite) {
      overwriteVersion = result.version; overwriteChallenge = '';
      $('overwrite-code').value = '';
      $('overwrite-code-fields').hidden = true;
      $('overwrite-confirm').hidden = true;
      $('overwrite-request').textContent = '上書きして確認コードを送る';
      $('overwrite-status').textContent = '';
      status.textContent = '';
      $('overwrite-dialog').showModal();
    } else complete(result);
  }
  catch (error) { status.textContent = error.message; }
  finally { lockSending(false); }
  if ($('overwrite-dialog').open && !overwriteChallenge) $('overwrite-request').focus();
};
$('overwrite-cancel').onclick = () => {
  if (pending) return;
  overwriteChallenge = ''; $('overwrite-dialog').close(); $('send').focus();
};
$('overwrite-dialog').addEventListener('cancel', event => { if (pending) event.preventDefault(); else overwriteChallenge = ''; });
$('overwrite-request').onclick = async () => {
  if (pending || !snapshot || !overwriteVersion) return;
  lockSending(true); overwriteChallenge = '';
  $('overwrite-status').textContent = '確認コードを送信しています……';
  try {
    const result = await rpc('request-edit-code', { ...snapshot, expectedVersion: overwriteVersion });
    overwriteChallenge = result.challengeId;
    $('overwrite-status').textContent = result.message;
    $('overwrite-code-fields').hidden = false;
    $('overwrite-confirm').hidden = false;
    $('overwrite-request').textContent = '確認コードを再送';
  } catch (error) { $('overwrite-status').textContent = error.message; }
  finally { lockSending(false); }
  if (overwriteChallenge) $('overwrite-code').focus();
};
$('overwrite-code-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (pending || !snapshot || !overwriteChallenge) return;
  const code = $('overwrite-code').value.trim();
  if (!/^\d{6}$/.test(code)) { $('overwrite-status').textContent = 'メールに届いた6桁の確認コードを入力してください。'; $('overwrite-code').focus(); return; }
  lockSending(true); $('overwrite-status').textContent = '登録内容を変更しています……';
  try { complete(await rpc('submit', { ...snapshot, overwrite: true, expectedVersion: overwriteVersion, challengeId: overwriteChallenge, code })); }
  catch (error) { $('overwrite-status').textContent = error.message; }
  finally { lockSending(false); }
});
window.addEventListener('beforeunload', event => { if (!finished && controls.size && (pending || Object.values(values()).some(v => typeof v === 'string' && v))) { event.preventDefault(); event.returnValue = ''; } });
function showEventDetails(details) {
  const labels = { event_date: '開催日', venue_name: '会場', venue_address: '会場住所', assembly_time: '集合予定時刻', event_end_time: '終了予定時刻', response_deadline: 'ご回答期限', organizer_name: '主催' };
  const line = Object.entries(labels).filter(([key]) => details[key]).map(([key, label]) => `${label}：${details[key]}`).join(' ／ ');
  $('event-details').textContent = line;
  $('event-details').hidden = !line;
}
async function init() {
  form.hidden = true;
  if (isPreview) {
    $('preview-notice').hidden = false;
    config = {};
    showEventDetails({ event_date: '2027年1月11日（月・祝）', venue_name: '京都市下京青少年活動センター' });
    build({});
    form.hidden = false;
    $('send').disabled = true;
    $('send').textContent = '表示確認中のため送信できません';
    return;
  }
  status.textContent = '受付状況を確認しています……';
  try {
    const result = await rpc('load');
    config = result.config;
    showEventDetails(config);
    build({}); form.hidden = false; status.textContent = '';
  } catch (error) { status.textContent = error.message + ' 時間をおいてページを再読み込みしてください。'; }
}
init();
