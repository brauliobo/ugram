import {getPlatformShell} from '@/ugram/platform';

export default function createDownloadAnchor(url, fileName, onRemove) {
  void getPlatformShell().saveFile?.({
    url,
    fileName,
    onComplete: onRemove
  });
}
