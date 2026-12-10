/**
 * 投句一覧Word用の運営向け書き出し。
 * khb2027_webapp.gsと同じGASプロジェクトに追加し、exportSubmissionListDataを手動実行する。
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
  const stamp = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd-HHmmss');
  const file = DriveApp.createFile(Utilities.newBlob(JSON.stringify(data, null, 2),
    'application/json', `khb2027-submission-list-${stamp}.json`));
  console.log(`投句一覧データ（${data.teamCount}チーム）: ${file.getUrl()}`);
  return file.getUrl();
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
