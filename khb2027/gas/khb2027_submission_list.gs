/**
 * 投句一覧Word用の運営向け書き出し。
 * khb2027_webapp.gsと同じGASプロジェクトに追加する。
 * exportSubmissionListFromKuawaseSheet（先頭シート）またはexportSubmissionListData（投句）を手動実行する。
 * Web Appの公開APIには追加しない。Driveファイルの共有設定も変更しない。
 */
function exportSubmissionListData() {
  const topics = fetchPublishedTopics();
  const lock = LockService.getScriptLock();
  waitForRequestLock(lock);
  let data;
  try {
    const values = getSheet('投句', SUBMISSION_HEADERS).getDataRange().getValues();
    data = makeSubmissionListData(values, topics, requiredProperty('KHB_TOP_COMPETITION_NAME'));
  } finally {
    releaseRequestLock(lock);
  }
  return saveSubmissionListData(data);
}

/** 同じ受付マスター内のKuawase用先頭シートから書き出す。再生成や並び替えはしない。 */
function exportSubmissionListFromKuawaseSheet() {
  const lock = LockService.getScriptLock();
  waitForRequestLock(lock);
  let data;
  try {
    const book = SpreadsheetApp.openById(requiredProperty('KHB_SPREADSHEET_ID'));
    const sheet = book.getSheets()[0];
    if (!sheet || ['エントリー', '投句', '投句履歴', '運用ログ'].includes(sheet.getName())) {
      throw new Error('Kuawase用のシートを一番左に配置してください。');
    }
    const first = sheet.getRange(1, 1, 1, 16).getValues()[0];
    const count = kuawaseListTeamCount(first);
    if (sheet.getLastRow() < count + 2) throw new Error('D1のチーム数に対してデータ行が不足しています。');
    data = makeKuawaseSubmissionListData(sheet.getRange(1, 1, count + 2, 52).getValues());
  } finally {
    releaseRequestLock(lock);
  }
  return saveSubmissionListData(data);
}

function saveSubmissionListData(data) {
  const stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd-HHmmss');
  const file = DriveApp.createFile(Utilities.newBlob(JSON.stringify(data, null, 2),
    'application/json', `khb2027-submission-list-${stamp}.json`));
  console.log(`投句一覧データ（${data.teamCount}チーム）: ${file.getUrl()}`);
  return file.getUrl();
}

function kuawaseListTeamCount(first) {
  const count = Number(first && first[3]);
  if (!Number.isSafeInteger(count) || count < 1 || count > 1048574) {
    throw new Error('D1のチーム数を正の整数で指定してください。');
  }
  if (Number(first[5]) !== 5) throw new Error('このWordテンプレートの兼題数は5です。F1を確認してください。');
  return count;
}

function makeKuawaseSubmissionListData(values) {
  const first = values[0];
  const teamCount = kuawaseListTeamCount(first);
  const columnName = index => {
    let name = '';
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
    return name;
  };
  const read = (row, column) => {
    const value = values[row] && values[row][column];
    const text = value == null ? '' : String(value);
    if (!text.trim() || /[\r\n]/.test(text) || /^#(?:REF!|DIV\/0!|VALUE!|NAME\?|N\/A|NUM!|NULL!|ERROR!|SPILL!|CALC!)$/.test(text)) {
      throw new Error(`${columnName(column)}${row + 1}が空欄・改行入り、またはエラーです。`);
    }
    return text;
  };
  const competitionName = read(0, 1);
  const labels = ['リーグ戦①', 'リーグ戦②', 'リーグ戦③', '準決勝', '決勝戦'];
  const positions = ['先鋒', '次鋒', '中堅', '副将', '大将'];
  const rounds = labels.map((label, index) => {
    const rawTitle = read(0, 7 + index * 2);
    const end = rawTitle.lastIndexOf('」');
    const title = rawTitle.startsWith('「') && end > 1 ? rawTitle.slice(1, end) : rawTitle;
    const slots = index === 4 ? [0, 1, 2, 3, 4] : [0, 2, 4];
    const poems = [];
    for (let team = 0; team < teamCount; team += 1) {
      const row = team + 2;
      const teamName = read(row, 1);
      slots.forEach(slot => {
        const column = 2 + index * 10 + slot * 2;
        poems.push({ number: poems.length + 1, team: teamName, position: positions[slot],
          poem: read(row, column), author: read(row, column + 1) });
      });
    }
    return { label, title, poems };
  });
  return { schema: 'khb2027-submission-list-v1', competitionName, teamCount, rounds };
}

function makeSubmissionListData(values, topics, competitionName) {
  const headers = values[0];
  if (!headers || headers.length !== SUBMISSION_HEADERS.length
    || !SUBMISSION_HEADERS.every((header, index) => headers[index] === header)) {
    throw new Error('投句シートの列構成を確認してください。');
  }
  const submissions = values.slice(1).filter(row => row.some(value => value !== ''))
    .map(row => Object.fromEntries(headers.map((key, index) => [key, row[index]])));
  if (!submissions.length) throw new Error('投句データがありません。');
  const labels = ['リーグ戦①', 'リーグ戦②', 'リーグ戦③', '準決勝', '決勝戦'];
  const titles = topics.league.concat([topics.semifinal, topics.final]);
  if (titles.length !== 5 || titles.some(title => typeof title !== 'string' || !title.trim())) {
    throw new Error('兼題情報が不足しています。');
  }
  const positions = ['先鋒', '次鋒', '中堅', '副将', '大将'];
  const rounds = titles.map((title, index) => {
    const round = index + 1;
    const end = title.lastIndexOf('」');
    const poems = [];
    // 投句シートの行順を保持する。チーム名で再ソートしない。
    submissions.forEach(submission => {
      const slots = round === 5 ? [1, 2, 3, 4, 5] : [1, 3, 5];
      slots.forEach(slot => {
        const team = submission.teamName;
        const poem = submission[`k${round}_${slot}`];
        const author = submission[`k${round}_${6 - slot}_author`];
        if ([team, poem, author].some(value => typeof value !== 'string' || !value.trim())) {
          throw new Error(`${labels[index]}にチーム名・句・作者が不足した投句行があります。`);
        }
        poems.push({ number: poems.length + 1, team, position: positions[slot - 1], poem, author });
      });
    });
    return { label: labels[index], title: title.startsWith('「') && end > 1 ? title.slice(1, end) : title, poems };
  });
  return { schema: 'khb2027-submission-list-v1', competitionName, teamCount: submissions.length, rounds };
}
