import downloadsRegistry, {DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {getPlatformDownloads} from '@/ugram/platform';

function absolutePath(path) {
  const value = path?.trim();
  return /^(?:\/|[a-z]:[\\/]|\\\\)/i.test(value) ? value : undefined;
}

async function downloadedPath(downloads, target) {
  const direct = absolutePath(target.filePath) || absolutePath(target.path);
  if(direct) return direct;
  const {peerId, mid} = target;
  if(peerId === undefined || mid === undefined) return;
  const match = entries => entries.find(entry =>
    String(entry.peerId) === String(peerId) && Number(entry.mid) === Number(mid) &&
    (entry.status || entry.state) === DOWNLOAD_STATUS.COMPLETED && absolutePath(entry.filePath)
  )?.filePath.trim();
  const registered = match(downloadsRegistry.getSnapshot().items);
  if(registered || !downloads.getHistory) return registered;
  return match(await downloads.getHistory());
}

export default function showInFolderButton(getTarget) {
  let reveal;
  return {
    icon: 'folder',
    text: 'ShowInFolder',
    verify: async() => {
      const downloads = getPlatformDownloads();
      const show = downloads?.showInFolder || downloads?.showItemInFolder || downloads?.openFolder;
      if(typeof show !== 'function') return false;
      const target = getTarget();
      if(!target) return false;
      const path = await downloadedPath(downloads, target);
      if(!path) return false;
      reveal = () => show.call(downloads, path);
      return true;
    },
    onClick: () => reveal()
  };
}
