import {mountTranslationPlate} from '@components/chat/translationPlateVue';
import {createTranslationModel} from '@components/chat/translationModel';
import {createChatTranslationAdapter} from '@components/chat/translationAdapter';
export {mountTranslationPlate};
export default function createChatTranslationPlate(topbar, chat) {
    const model = createTranslationModel(createChatTranslationAdapter(chat));
    const plate = mountTranslationPlate(model, topbar.setFloating);
    return plate;
}
