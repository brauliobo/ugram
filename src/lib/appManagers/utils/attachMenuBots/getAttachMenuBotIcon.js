import { ATTACH_MENU_BOT_ICON_NAME } from '@appManagers/constants';
export default function getAttachMenuBotIcon(attachMenuBot) {
    if (!attachMenuBot) {
        return;
    }
    return attachMenuBot.icons.find((icon) => icon.name === ATTACH_MENU_BOT_ICON_NAME);
}
