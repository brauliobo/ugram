import resizeableImage from '@lib/cropper';
import PopupElement from '.';
import { _i18n } from '@lib/langPack';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import readBlobAsDataURL from '@helpers/blob/readBlobAsDataURL';
import appDownloadManager from '@lib/appDownloadManager';
import Button from '@components/button';
import '@components/popups/editAvatar.scss';
export default class PopupAvatar extends PopupElement {
    constructor(options = {}) {
        super('popup-avatar', { closable: true });
        this.image = new Image();
        this.cropper = {
            crop: () => { },
            removeHandlers: () => { }
        };
        this.h6 = document.createElement('h6');
        _i18n(this.h6, 'Popup.Avatar.Title');
        this.btnClose.classList.remove('btn-icon');
        this.header.append(this.h6);
        this.cropContainer = document.createElement('div');
        this.cropContainer.classList.add('crop');
        this.cropContainer.append(this.image);
        if (options.isForum) {
            this.cropContainer.classList.add('is-forum');
        }
        this.input = document.createElement('input');
        this.input.type = 'file';
        this.input.style.display = 'none';
        this.listenerSetter.add(this.input)('change', (e) => {
            const file = e.target.files[0];
            if (!file) {
                return;
            }
            readBlobAsDataURL(file).then((contents) => {
                this.image = new Image();
                this.cropContainer.append(this.image);
                this.image.src = contents;
                this.image.onload = () => {
                    /* let {w, h} = calcImageInBox(this.image.naturalWidth, this.image.naturalHeight, 460, 554);
                    cropContainer.style.width = w + 'px';
                    cropContainer.style.height = h + 'px'; */
                    this.show();
                    this.cropper = resizeableImage(this.image, this.canvas);
                    this.input.value = '';
                };
            });
        }, false);
        this.btnConfirm = Button(`btn-primary btn-color-primary btn-circle btn-crop btn-icon z-depth-1`, { noRipple: true, icon: 'check' });
        attachClickEvent(this.btnConfirm, () => {
            this.cropper.crop();
            this.hide();
            this.canvas.toBlob((blob) => {
                this.blob = blob; // save blob to send after reg
                this.darkenCanvas();
                this.resolve();
            }, 'image/jpeg', 1);
        }, { listenerSetter: this.listenerSetter });
        this.container.append(this.cropContainer, this.btnConfirm, this.input);
        this.addEventListener('closeAfterTimeout', () => {
            this.cropper.removeHandlers();
            if (this.image) {
                this.image.remove();
            }
        });
    }
    resolve() {
        this.onCrop(() => {
            return appDownloadManager.upload(this.blob);
        });
    }
    open(postCanvas, onCrop) {
        this.canvas = postCanvas;
        this.onCrop = onCrop;
        this.input.click();
    }
    darkenCanvas() {
        const ctx = this.canvas.getContext('2d');
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
}
