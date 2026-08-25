import appDownloadManager from '@lib/appDownloadManager';

export function computeAvatarVideoStartTs(editorResult) {
  const editing = editorResult.editingMediaState;
  const sourceDuration = editorResult.videoDuration || 0;
  const trimStartSec = editing.videoCropStart * sourceDuration;
  const coverSec = editing.videoThumbnailPosition * sourceDuration;
  const clipLengthSec = editing.videoCropLength * sourceDuration;

  return Math.min(Math.max(0, coverSec - trimStartSec), clipLengthSec);
}

export function avatarResultPayloadToUploadPayload(editorResult, resultPayload, namePrefix = 'avatar') {
  if(editorResult.isVideo) {
    if(!resultPayload.thumb) return;

    return {
      file: () => appDownloadManager.upload(resultPayload.thumb.blob, `${namePrefix}-cover.jpg`),
      video: () => appDownloadManager.upload(resultPayload.blob, `${namePrefix}.mp4`),
      videoStartTs: computeAvatarVideoStartTs(editorResult)
    };
  }

  return {
    file: () => appDownloadManager.upload(resultPayload.blob, `${namePrefix}.jpg`)
  };
}

export async function mediaEditorResultToAvatarPayload(editorResult, namePrefix = 'avatar') {
  const resultPayload = await editorResult.getResult();
  return avatarResultPayloadToUploadPayload(editorResult, resultPayload, namePrefix);
}
