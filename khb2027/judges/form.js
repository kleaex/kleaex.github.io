import { JUDGE_GAS_URL } from './config.js';

const rules = window.JudgeForm;
const $ = id => document.getElementById(id);
const form = $('judge-form') || document.querySelector('form');
const status = $('status');
const isPreview = document.documentElement?.dataset.preview === 'true';
const token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
// Keep invitation credentials out of the address bar and browser referrers.
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
let config = {}, snapshot = null, pending = false, finished = false;
const controls = new Map();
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
function update() {
  const data = values();
  rules.all.forEach(f => {
    const { wrap, inputs, necessity } = controls.get(f.name);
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
  });
  $('same-origin-wrap').hidden = !(data.transport_arrangement === 'host');
  if ($('same-origin').checked && data.transport_arrangement === 'host') controls.get('return_destination').inputs[0].value = data.outbound_origin;
  const count = rules.nights(data);
  $('nights').hidden = data.accommodation_arrangement !== 'host';
  $('nights').textContent = count > 0 ? `ご希望の宿泊数：${count}泊` : 'チェックイン日・チェックアウト日を選ぶと宿泊数を表示します。';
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
      if (f.guidance) {
        const guidance = node('aside', '', 'notice judge-guidance');
        guidance.append(node('h3', f.guidance.title));
        f.guidance.paragraphs.forEach(text => guidance.append(node('p', text)));
        wrap.append(guidance);
      }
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
      controls.set(f.name, { wrap, inputs, necessity }); section.append(wrap);
      if (f.name === 'return_destination') {
        const label = node('label', '', 'choice'); label.id = 'same-origin-wrap';
        const check = node('input'); check.type = 'checkbox'; check.id = 'same-origin';
        label.append(check, node('span', '往路の出発地と同じ')); wrap.append(label);
      }
      if (f.name === 'checkout_date') { const p = node('p', '', 'form-note'); p.id = 'nights'; p.setAttribute('aria-live', 'polite'); section.append(p); }
      if (f.name === 'terms_ack') {
        const p = node('p', '', 'form-note');
        const a = node('a', '開催要項・詳細要項（大会ページ）'); a.href = '../index.html#about'; a.target = '_blank'; a.rel = 'noopener';
        p.append(a, document.createTextNode('と、個別にご案内している文書をご確認ください。')); wrap.prepend(p);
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
    for (const [name, value] of Object.entries({ action, token, requestId: id, replyOrigin: location.origin, payload: JSON.stringify(payload) })) {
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
  form.hidden = true; $('review').hidden = true; $('intro').hidden = true; $('complete').hidden = false;
  $('mail-status').textContent = result.mailSent === false ? '登録は完了していますが、受付メールを送信できませんでした。再送せず、担当までご連絡ください。' : result.mailSent === true ? 'ご登録のメールアドレスへ受付メールを送信しました。' : '登録済みです。変更がある場合は、担当までご連絡ください。';
  status.textContent = ''; step(2); $('complete').focus();
}
form.addEventListener('input', update);
form.addEventListener('change', update);
form.addEventListener('submit', event => {
  event.preventDefault();
  if (pending || finished) return;
  snapshot = rules.clean(values(), config);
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
    if (s.fields.some(f => f.name === 'checkout_date') && rules.nights(snapshot) > 0) dl.append(node('dt', '宿泊数'), node('dd', rules.nights(snapshot) + '泊'));
    section.append(dl); $('review-content').append(section);
  });
  form.hidden = true; $('review').hidden = false; status.textContent = ''; step(1); $('review').focus();
});
$('edit').onclick = () => { if (pending) return; $('review').hidden = true; form.hidden = false; status.textContent = ''; step(0); controls.get('judge_name').inputs[0].focus(); };
$('send').onclick = async () => {
  if (isPreview) { status.textContent = '表示確認用のため、回答は送信・保存されません。'; return; }
  if (pending || finished || !snapshot) return;
  pending = true; $('send').disabled = true; $('edit').disabled = true; status.textContent = '送信しています……';
  try { complete(await rpc('submit', snapshot)); }
  catch (error) { status.textContent = error.message; }
  finally { pending = false; $('send').disabled = false; $('edit').disabled = false; }
};
window.addEventListener('beforeunload', event => { if (!finished && controls.size && (pending || Object.values(values()).some(v => typeof v === 'string' && v))) { event.preventDefault(); event.returnValue = ''; } });
async function init() {
  form.hidden = true;
  if (isPreview) {
    $('preview-notice').hidden = false;
    config = {};
    $('event-details').append(node('dt', '開催日'), node('dd', '2027年1月11日（月・祝）'), node('dt', '会場'), node('dd', '京都市下京青少年活動センター'));
    build({});
    form.hidden = false;
    $('send').disabled = true;
    $('send').textContent = 'プレビューのため送信できません';
    return;
  }
  if (!JUDGE_GAS_URL) { status.textContent = 'ただいま登録受付の準備中です。ご案内までお待ちください。'; return; }
  if (!/^[a-f0-9]{64}$/.test(token)) { status.textContent = '個別にご案内した登録用URLからアクセスしてください。'; return; }
  status.textContent = '登録情報を確認しています……';
  try {
    const result = await rpc('load');
    if (result.submitted) { complete(result); return; }
    config = result.config;
    const labels = { event_date: '開催日', venue_name: '会場', venue_address: '会場住所', assembly_time: '集合予定時刻', event_end_time: '終了予定時刻', response_deadline: 'ご回答期限', organizer_name: '主催' };
    Object.entries(labels).forEach(([key, label]) => { if (config[key]) $('event-details').append(node('dt', label), node('dd', config[key])); });
    build(result.judge); form.hidden = false; status.textContent = '';
  } catch (error) { status.textContent = error.message + ' ページを再読み込みする場合は、元の個別URLから開き直してください。'; }
}
init();
