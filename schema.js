const {execSync} = require('child_process');
const {readFileSync, writeFileSync} = require('fs');

const willPaste = process.argv[2] === '1';
const sourceFile = process.argv[2];

let sourceContent = (() => {
  if(willPaste) {
    return execSync('pbpaste', {encoding: 'utf8'});
  }
  if(sourceFile) {
    return readFileSync(sourceFile, 'utf8');
  }
})();

if(sourceContent) {
  const path = `${__dirname}/src/scripts/in/schema.json`;
  const schemaIn = readFileSync(path, 'utf8');
  const replaced = schemaIn.replace(/("API": ).+?(,\n)/, `$1${sourceContent}$2`);
  writeFileSync(path, replaced);
}

execSync(`node ${__dirname}/src/scripts/format_schema.js`);
const formattedSchema = readFileSync(`${__dirname}/src/scripts/out/schema.json`, 'utf8');

const schemaJsPath = `${__dirname}/src/lib/mtproto/schema.js`;
const schemaJs = readFileSync(schemaJsPath, 'utf8');
const replaced = schemaJs.replace(/(export default )\{.+?\};/, `$1${formattedSchema};`);
writeFileSync(schemaJsPath, replaced);
