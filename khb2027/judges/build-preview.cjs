// Produce a file that can be opened directly, without a web server or GAS.
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n/g, '\n');
const css = ['../css/color.css', '../css/forms.css', '../css/submit.css', 'judges.css']
  .map(name => read(name).replace(/^@charset[^;]+;\s*/gm, '').replace(/^@import[^;]+;\s*/gm, '')).join('\n');
const controller = read('form.js').replace("import { JUDGE_GAS_URL } from './config.js';", "const JUDGE_GAS_URL = '';" );
const script = (read('schema.js') + '\n' + controller).replace(/<\/script/gi, '<\\/script');
const html = read('index.html')
  .replace('<html lang="ja">', '<html lang="ja" data-preview="true">')
  .replace('<title>関西俳句バトル2027 審査員登録フォーム</title>', '<title>【プレビュー】関西俳句バトル2027 審査員登録フォーム</title>')
  .replace('  <link rel="stylesheet" href="../css/submit.css">\n  <link rel="stylesheet" href="judges.css">', () => '<style>\n' + css + '\n</style>')
  .replace('  <script src="schema.js"></script>\n  <script type="module" src="form.js"></script>', () => '<script>\n' + script + '\n</script>');
if (/<script[^>]+src=|<script[^>]+type="module"|<link[^>]+rel="stylesheet"/.test(html)) throw new Error('Preview still depends on external scripts or styles');
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('Created khb2027/judges/preview.html');
