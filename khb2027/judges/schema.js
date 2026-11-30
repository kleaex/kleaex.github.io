/* Browser / Google Apps Script shared form rules. Copy unchanged to GAS as schema.gs. */
(function (root) {
  'use strict';
  const opt = (...pairs) => pairs.map(([value, label]) => ({ value, label }));
  const arrangement = opt(['host', '主催者による手配を希望する'], ['self', '自身で手配する']);
  const any = ['any', '特に希望なし'];
  const host = d => d.transport_arrangement === 'host';
  const self = d => d.transport_arrangement === 'self';
  const sections = [];
  let fields;
  function section(title, note = '') { fields = []; sections.push({ title, note, fields }); }
  function field(name, label, type = 'text', required = false, extras = {}) {
    fields.push({ name, label, type, required, max: type === 'textarea' ? 4000 : 200, ...extras });
  }
  section('基本情報');
  field('judge_name', '氏名', 'text', true, { autocomplete: 'name', max: 100 });
  field('email', 'メールアドレス', 'email', true, { autocomplete: 'email', max: 254 });
  field('affiliation', '所属・結社等', 'text', false, { note: 'Webサイト、パンフレットなどに掲載させていただくほか、当日の審査員紹介でも併せて紹介いたします。', placeholder: '例）「★★」代表、「〇〇」主宰、「××」同人、「■■」所属' });
  field('profile', 'プロフィール', 'textarea', true, { note: 'Webサイト、パンフレットなどに掲載させていただくプロフィールをお願いいたします。\nなお、プロフィールは、当方で誤字脱字の訂正など、当方で最低限の校正を行う場合がありますので予めご了承ください。', reference: { label: '昨年大会の審査員紹介（プロフィールの参考）', url: 'https://ksluweb.github.io/khb2026/index.html#entry' } });
  field('phone', '当日ご連絡可能な電話番号', 'tel', true, { autocomplete: 'tel', placeholder: '例）090-1234-5678', note: '交通機関の遅延や当日の緊急連絡等に使用させていただきます。ハイフンあり・なしのいずれでも入力できます。', max: 40 });
  section('昼食について');
  field('dietary_requirements', '昼食に関するご希望・配慮事項', 'textarea', false, { note: '食物アレルギーや宗教上の理由など、食べられないものや苦手なものがおありの場合はご記入ください。' });
  section('交通機関の手配', 'なお、誠に恐縮ではございますが、当団体の予算上の都合によりまして、新幹線および飛行機等につきましては、普通席相当でのご用意またはお支払いとさせていただきたく存じます。なにとぞご容赦くださいますよう、お願い申し上げます。\n\nグリーン車・ビジネスクラス等、普通席相当を超える座席をご希望の場合は、差額をご本人にご負担いただくことでご利用いただけます。ご予約・手配前に事務局までご相談ください。');
  field('transport_arrangement', '交通機関の手配について、ご希望をお聞かせください。', 'radio', true, { options: opt(['host', '主催者による手配'], ['self', 'ご自身で手配'], ['other', 'その他']) });
  ['outbound', 'return'].forEach(side => {
    const title = side === 'outbound' ? '往路' : '復路';
    const when = host;
    field(side + '_date', title + 'の出発日', 'date', true, { when });
    field(side === 'outbound' ? 'outbound_origin' : 'return_destination', title + (side === 'outbound' ? 'の出発地（駅・空港等）' : 'の目的地（駅・空港等）'), 'text', true, { when, placeholder: '〇〇駅、〇〇空港など' });
    field(side + '_transport', title + 'の希望交通手段', 'text', false, { when, placeholder: '例）新幹線（のぞみ〇号）、航空機（〇〇航空〇便）など' });
    field(side + '_time_preference', title + 'の希望出発・到着時間', 'textarea', false, { when, placeholder: side === 'outbound' ? '午前10時以降に出発、午後5時までに現地到着を希望' : '審査終了後に出発、午後9時までに帰着を希望' });
  });
  field('seat_preference', '座席のご希望', 'radio', false, { when: host, options: opt(['window', '窓側'], ['aisle', '通路側'], any), note: 'ご希望の旅程をもとに旅程案を作成し、ご確認いただいたうえで手配を進めます。空席状況等により、ご希望に添えない場合がございます。' });
  field('transport_notes', 'その他、交通機関の手配に関するご希望', 'textarea', false, { when: host, note: '乗り換え回数、航空会社、利用空港、お荷物、私用を兼ねた旅程など、手配にあたり留意すべき事項がございましたら、ご記入ください。航空券の手配に必要な情報は、後日個別に確認させていただく場合がございます。' });
  field('transport_receipt_ack', '交通費の領収書等の提出について', 'check', true, { when: self, checkLabel: '領収書等の提出が必要であることを確認しました。', note: '会計処理および助成金等に係る報告手続きのため、領収書等のご提出をお願いいたします。領収書の宛名は「関西俳句バトル実行委員会」としてください。航空機をご利用の場合は、搭乗証明書や搭乗券、旅程・運賃明細等も必要となる場合がありますので併せて保管してください。\n\n公共交通機関の利用を原則としております。自家用車・タクシーのご利用や私用を兼ねた旅程等は、事前にご相談ください。精算方法・必要書類の詳細は別途ご案内いたします。' });
  field('transport_consultation', '交通機関の手配に関するご希望・ご相談事項', 'textarea', true, { when: d => d.transport_arrangement === 'other' });
  section('宿泊先の手配', '遠方からお越しで宿泊が必要な場合は、ご希望をお聞かせください。宿泊は、原則として前泊・後泊各1泊といたします。');
  field('accommodation_arrangement', '宿泊先の手配について、ご希望をお聞かせください。', 'radio', true, { options: arrangement.concat(opt(['none', '宿泊不要'], ['other', 'その他・相談したい'])) });
  const hotelHost = d => d.accommodation_arrangement === 'host';
  const hotelSelf = d => d.accommodation_arrangement === 'self';
  field('checkin_date', 'チェックイン希望日', 'date', true, { when: hotelHost, guidance: { title: '主催者による宿泊手配の場合', paragraphs: ['宿泊先につきましては、会場へのアクセスやご滞在時の利便性等を考慮し、主催者側にて選定・手配いたします。', '客室は原則としてお一人様1室でのご用意となります。'] } });
  field('checkout_date', 'チェックアウト希望日', 'date', true, { when: hotelHost });
  field('checkin_time', 'チェックイン予定時刻', 'time', false, { when: hotelHost });
  field('room_preference', '客室のご希望', 'radio', true, { when: hotelHost, options: opt(['non_smoking', '禁煙室'], ['smoking', '喫煙室'], any) });
  field('accommodation_notes', '宿泊施設に関するその他のご希望', 'textarea', false, { when: hotelHost, note: '宿泊施設や客室設備等に関するご希望がございましたら、以下の欄にご記入ください。なお、空室状況や予算等により、ご希望に添えない場合がございますので、あらかじめご了承ください。' });
  field('self_checkin_date', 'チェックイン予定日', 'date', false, { when: hotelSelf, guidance: { title: 'ご自身で宿泊先を手配される場合', paragraphs: ['宿泊費につきましては、1名1泊あたり15,000円（税込・宿泊税等を含む）を上限として、実費をお支払いいたします。', '上限額を超える宿泊施設をご利用予定の場合は、ご予約前に事務局までご相談ください。', 'なお、私用による延泊や宿泊に付随する個人的なサービス等の費用は、ご本人のご負担となります。'] } });
  field('self_checkout_date', 'チェックアウト予定日', 'date', false, { when: hotelSelf });
  field('self_hotel_name', '宿泊予定施設名', 'text', false, { when: hotelSelf, note: 'すでにお決まりの場合のみ、ご記入ください。' });
  field('accommodation_receipt_ack', '宿泊費の領収書等の提出について', 'check', true, { when: hotelSelf, checkLabel: '領収書等の提出が必要であることを確認しました。', note: '会計処理および助成金等に係る報告手続きのため、宿泊費の領収書等のご提出をお願いいたします。領収書の宛名は「関西俳句バトル実行委員会」としてください。私用による延泊等は事前にご相談ください。精算方法・必要書類の詳細は別途ご案内いたします。' });
  field('accommodation_consultation', '宿泊先の手配に関するご希望・ご相談事項', 'textarea', true, { when: d => d.accommodation_arrangement === 'other' });
  section('その他のご希望');
  field('private_itinerary', '私用を兼ねた旅程について', 'radio', true, { options: opt(['no', '特になし'], ['yes', '私用を兼ねた旅程・延泊等を希望する'], ['undecided', '未定']), note: '事業に直接関係しない交通費・宿泊費等につきましては、ご本人のご負担となる場合がございます。' });
  field('private_itinerary_notes', '私用を兼ねた旅程の詳細', 'textarea', true, { when: d => d.private_itinerary === 'yes', note: 'ご希望の日程や旅程等について、お聞かせください。' });
  field('accessibility_requirements', '移動・滞在に関する配慮事項', 'textarea', false, { note: '移動やご滞在にあたり、必要なサポートや配慮すべき事項がございましたら、ご記入ください。' });
  field('additional_notes', 'コメント・特記事項', 'textarea', false, { note: 'その他、ご不明点やご要望、ご連絡事項がございましたら、自由にご記入ください。' });
  section('要項・ご連絡の確認');
  field('terms_ack', '要項確認', 'check', true, { checkLabel: '確認し、承諾します', note: '開催要項、詳細要項および、審査員の先生方にご案内している文書の内容を確認し、記載の事項についてご承諾ください。' });
  field('contact_ack', 'ご連絡について', 'check', true, { checkLabel: '確認しました', note: '内容に関するご質問がある場合、または変更がある場合は、年末年始期間中でも、関西文芸交流会 関西俳句バトル担当(klea.ex+khb@gmail.com)にご連絡くださいますよう、お願いいたします。なお、昨年大会から連絡先が変更となっていますのでご注意ください。' });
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
  function nights(d) { return validDate(d.checkin_date) && validDate(d.checkout_date) ? Math.round((Date.parse(d.checkout_date) - Date.parse(d.checkin_date)) / 86400000) : 0; }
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
        if (!/^0\d{9,10}$/.test(digits) && !/^\+[1-9]\d{7,14}$/.test(digits)) fail('電話番号を確認してください。例：090-1234-5678（海外の番号は国番号を含めて + から入力してください）。');
      }
      if (f.type === 'date' && !validDate(v)) fail('日付を確認してください。');
      if (f.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail('時刻を確認してください。');
    });
    [['outbound_date', 'return_date', false], ['checkin_date', 'checkout_date', true], ['self_checkin_date', 'self_checkout_date', true]].forEach(([start, end, strict]) => {
      if (d[start] && d[end] && (strict ? d[end] <= d[start] : d[end] < d[start])) errors.push({ name: end, message: all.find(f => f.name === end).label + 'の日付の前後関係を確認してください。' });
    });
    return errors;
  }
  function display(f, v) {
    if (f.type === 'check') return v ? f.checkLabel : '';
    if (f.options) return (Array.isArray(v) ? v : [v]).map(x => (f.options.find(o => o.value === x) || {}).label || '').join('、');
    return v;
  }
  root.JudgeForm = { sections, all, visible, required, clean, validate, nights, display };
})(typeof globalThis !== 'undefined' ? globalThis : this);
