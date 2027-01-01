import {unzip} from 'fflate';
import backend from '@backend';

const textLimit = 32 * 1024 * 1024;

async function readArchive(file) {
  const {fileSize} = await backend.session.getLimits();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let total = 0;
  const filter = ({name, originalSize}) => {
    if(name.startsWith('__MACOSX/') || name.endsWith('/') || !originalSize) return false;
    total += originalSize;
    return total <= fileSize;
  };
  const entries = await new Promise((resolve, reject) => {
    unzip(bytes, {filter}, (error, files) => error ? reject(error) : resolve(files));
  });
  if(total > fileSize) throw new Error('Archive too large');
  return Object.entries(entries).map(([name, data]) => new File([data], name.split('/').pop()));
}

export async function readHistory(file) {
  const files = /\.zip$/i.test(file.name) ? await readArchive(file) : [file];
  const transcript = files.find((item) => /\.txt$/i.test(item.name));
  if(!transcript?.size || transcript.size > textLimit) throw new Error('Invalid transcript');
  const header = (await transcript.text()).split(/\r?\n/, 100).join('\n');
  const parsed = await backend.history.inspectImport(header);
  return {transcript, parsed, attachments: files.filter((item) => item !== transcript)};
}
