var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import showPickUserPopup from '@components/popups/pickUser';
export function showForwardShareModalE2E() {
    return showPickUserPopup({
        titleLangKey: 'ShareTo',
        peerType: ['custom'],
        multiSelect: 'enabled',
        useTopics: true,
        showSelectedChips: false,
        recipientGrid: true,
        footerButtonProps: { langKey: 'Send' },
        getMoreCustom: () => __awaiter(this, void 0, void 0, function* () {
            return ({
                result: [rootScope.myId],
                isEnd: true
            });
        }),
        onSelect: () => undefined
    });
}
