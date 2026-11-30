// Generate the single-file GAS deployment artifact from the editable sources.
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8').replace(/\r\n/g, '\n');
function sharedRules(script = read('form.js')) {
  const match = script.match(/\/\/ BEGIN SHARED RULES\n([\s\S]*?)\n\/\/ END SHARED RULES/);
  if (!match) throw new Error('Shared form rules are missing from form.js');
  return match[1];
}
function buildOutputs() {
  const script = read('form.js');
  const gas = '// 自動生成: 直接編集しないでください。node khb2027/judges/build.cjs で再生成します。\n'
    + sharedRules(script) + '\n\n' + read('gas/judges-source.gs');
  return { 'gas/judges.gs': gas };
}
if (require.main === module) {
  const check = process.argv.includes('--check');
  for (const [name, content] of Object.entries(buildOutputs())) {
    if (check) {
      if (read(name) !== content) throw new Error(name + ' is outdated. Run node khb2027/judges/build.cjs');
    } else fs.writeFileSync(path.join(__dirname, name), content);
  }
  console.log(check ? 'Generated files are current.' : 'Generated gas/judges.gs.');
}
module.exports = { sharedRules, buildOutputs };
