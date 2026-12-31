import canVideoBeAnimated from '@appManagers/utils/docs/canVideoBeAnimated';
import {MAX_EDITABLE_VIDEO_SIZE} from '@components/mediaEditor/support';
import createStickersDropdown from '@components/popups/createPoll/stickersDropdown';
import {getFileAndOpenEditor} from '@helpers/getFileAndOpenEditor';
import {createPosterFromVideo} from '@helpers/createPoster';
import createVideo from '@helpers/dom/createVideo';
import {ObjectURLScope} from '@helpers/objectUrl';
import onMediaLoad from '@helpers/onMediaLoad';
import detectVideoHasSound from '@helpers/video/detectVideoHasSound';
import backend from '@backend';

export class PollMediaController {
  constructor(options) {
    this.options = options;
    this.objectURLs = new ObjectURLScope();
    this.operation = 0;
    this.disposed = false;
  }

  supports(type) {
    return this.options.supportedMediaTypes.includes(type);
  }

  selectFile() {
    if(this.options.selectMedia) {
      void Promise.resolve(this.options.selectMedia()).then((media) => this.attach(media));
      return;
    }
    getFileAndOpenEditor({
      canImageResultInGIF: this.supports('gif'),
      acceptMediaTypes: ['photo', 'video'].filter((type) => this.supports(type)),
      shouldOpenEditor: (file) => !(file.type.startsWith('video/') && file.size > MAX_EDITABLE_VIDEO_SIZE),
      onSkipEditor: (file) => void this.attachDirectVideo(file),
      onFinish: ({editorResult}) => void this.finishEditor(editorResult)
    });
  }

  async finishEditor(editorResult) {
    const token = ++this.operation;
    this.attach({type: 'pending'});
    try {
      const result = await editorResult.getResult();
      editorResult.animatedPreview?.remove();
      if(!this.current(token)) return;
      if(!editorResult.isVideo) {
        const objectUrl = this.objectURLs.create(result.blob);
        this.attach({
          type: 'photo',
          objectUrl,
          blob: result.blob,
          width: editorResult.width,
          height: editorResult.height
        });
        return;
      }
      await this.attachVideo(result.blob, {
        hasSound: result.hasSound,
        thumb: result.thumb,
        width: editorResult.width,
        height: editorResult.height
      }, token);
    } catch(error) {
      editorResult.animatedPreview?.remove();
      if(this.current(token)) this.attach(undefined);
    }
  }

  async attachDirectVideo(file) {
    const token = ++this.operation;
    this.attach({type: 'pending'});
    await this.attachVideo(file, {}, token);
  }

  async attachVideo(blob, metadata, token) {
    const objectUrl = this.objectURLs.create(blob);
    const video = createVideo({});
    video.src = objectUrl;
    video.muted = true;
    video.preload = 'metadata';
    try {
      await onMediaLoad(video);
      if(!this.current(token)) return;
      const hasSound = metadata.hasSound ?? await detectVideoHasSound(video).catch(() => true);
      if(!this.current(token)) return;
      const thumb = metadata.thumb || await createPosterFromVideo(video);
      if(!this.current(token)) return;
      const thumbUrl = this.objectURLs.create(thumb.blob);
      const isAnimated = this.supports('gif') && canVideoBeAnimated({
        noSound: !hasSound,
        size: blob.size,
        isEditingMediaFromAlbum: false
      });
      this.attach({
        type: 'video',
        objectUrl,
        blob,
        width: metadata.width || video.videoWidth,
        height: metadata.height || video.videoHeight,
        duration: video.duration,
        isAnimated,
        hasSound,
        thumb: {
          url: thumbUrl,
          blob: thumb.blob,
          size: thumb.size,
          isCover: !isAnimated && !!metadata.thumb
        }
      });
    } catch(error) {
      if(this.current(token)) this.attach(undefined);
    }
  }

  chooseSticker(pivot) {
    this.stickerDropdown?.dispose();
    this.stickerDropdown = createStickersDropdown({
      pivot,
      onStickerClick: ({docId}) => this.attach({type: 'sticker', docId})
    });
  }

  async setLink(url) {
    const trimmed = url.trim();
    if(!trimmed) return;
    const token = ++this.operation;
    this.attach({type: 'link', url: trimmed});
    const preview = await backend.messages.getWebPagePreview(trimmed).catch(() => undefined);
    if(!preview || !this.current(token) || this.options.getAttachment()?.url !== trimmed) return;
    const canonicalUrl = preview.webpage._ === 'webPage' && preview.webpage.url ? preview.webpage.url : trimmed;
    this.attach({type: 'link', url: canonicalUrl, preview});
  }

  attach(media) {
    if(!this.disposed) this.options.onAttach(media);
  }

  remove() {
    ++this.operation;
    this.attach(undefined);
  }

  current(token) {
    return !this.disposed && token === this.operation;
  }

  dispose() {
    this.disposed = true;
    ++this.operation;
    this.stickerDropdown?.dispose();
    this.stickerDropdown = undefined;
    this.objectURLs.dispose();
  }
}
