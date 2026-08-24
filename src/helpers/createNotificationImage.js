var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { FontFamily } from '@config/font';
import { getPeerAvatarColorByPeer } from '@appManagers/utils/peers/getPeerColorById';
import getAbbreviation from '@lib/richTextProcessor/getAbbreviation';
import drawCircle from '@helpers/canvas/drawCircle';
import customProperties from '@helpers/dom/customProperties';
import readBlobAsDataURL from '@helpers/blob/readBlobAsDataURL';
let avatarCanvas;
let avatarContext;
let avatarGradients;
export default function createNotificationImage(managers, peerId, peerTitle) {
    return __awaiter(this, void 0, void 0, function* () {
        const peerPhoto = yield managers.appPeersManager.getPeerPhoto(peerId);
        if (peerPhoto) {
            const blob = yield managers.appAvatarsManager.downloadAvatar(peerId, peerPhoto, 'photo_small');
            if (blob) {
                return readBlobAsDataURL(blob);
            }
        }
        if (!avatarCanvas) {
            avatarCanvas = document.createElement('canvas');
            avatarContext = avatarCanvas.getContext('2d');
            const SIZE = 54;
            const dpr = 1;
            avatarCanvas.dpr = dpr;
            avatarCanvas.width = avatarCanvas.height = SIZE * dpr;
            avatarGradients = {};
        }
        else {
            avatarContext.clearRect(0, 0, avatarCanvas.width, avatarCanvas.height);
        }
        const peer = yield managers.appPeersManager.getPeer(peerId);
        const color = getPeerAvatarColorByPeer(peer);
        let gradient = avatarGradients[color];
        if (!gradient) {
            gradient = avatarGradients[color] = avatarContext.createLinearGradient(avatarCanvas.width / 2, 0, avatarCanvas.width / 2, avatarCanvas.height);
            const colorTop = customProperties.getProperty(`peer-avatar-${color}-top`);
            const colorBottom = customProperties.getProperty(`peer-avatar-${color}-bottom`);
            gradient.addColorStop(0, colorTop);
            gradient.addColorStop(1, colorBottom);
        }
        avatarContext.fillStyle = gradient;
        drawCircle(avatarContext, avatarCanvas.width / 2, avatarCanvas.height / 2, avatarCanvas.width / 2);
        avatarContext.fill();
        const fontSize = 20 * avatarCanvas.dpr;
        const abbreviation = getAbbreviation(peerTitle);
        avatarContext.font = `700 ${fontSize}px ${FontFamily}`;
        avatarContext.textBaseline = 'middle';
        avatarContext.textAlign = 'center';
        avatarContext.fillStyle = 'white';
        avatarContext.fillText(abbreviation.text, avatarCanvas.width / 2, avatarCanvas.height * (window.devicePixelRatio > 1 || true ? .5625 : .5));
        return avatarCanvas.toDataURL();
    });
}
