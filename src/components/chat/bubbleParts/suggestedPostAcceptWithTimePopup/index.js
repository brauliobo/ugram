import PopupElement from '@components/popups';
import SuggestedPostAcceptWithTimePopupContent from '@components/chat/bubbleParts/suggestedPostAcceptWithTimePopup/content';
export default class SuggestedPostAcceptWithTimePopup extends PopupElement {
    constructor({ peerId, message, offeredStars }) {
        super('suggested-post-popup', {
            overlayClosable: true,
            closable: true,
            body: true,
            title: 'SuggestedPosts.AcceptOffer'
        });
        const content = new SuggestedPostAcceptWithTimePopupContent;
        content.feedProps({
            peerId,
            message,
            offeredStars,
            onFinish: () => {
                this.hide();
            }
        });
        this.body.append(content);
    }
}
