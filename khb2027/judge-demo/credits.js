// ページ最下部に、練習試合で使用した句の作者を表示する。
// 作者は mockServer.js の HAIKU_AUTHORS に書く。空欄の句は表示しない。
(function () {
  'use strict';

  const { HAIKU, HAIKU_AUTHORS } = window.KHBMockServer;
  const list = document.querySelector('#demoCreditsList');
  const seen = new Set();

  Object.keys(HAIKU).sort((a, b) => a - b).forEach((epoch) => {
    ['red', 'white'].forEach((side) => {
      const text = HAIKU[epoch][side];
      const author = (HAIKU_AUTHORS[text] || '').trim();
      if (!author || seen.has(text)) return;
      seen.add(text);
      const li = document.createElement('li');
      li.textContent = `${text}　${author}`;
      list.appendChild(li);
    });
  });

  document.querySelector('#demoCredits').hidden = seen.size === 0;
})();
