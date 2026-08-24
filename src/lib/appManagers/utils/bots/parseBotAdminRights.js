import { BOT_ADMIN_RIGHTS_BY_LINK_NAME } from '@appManagers/utils/bots/constants';
export default function parseBotAdminRights(value) {
    const rights = {
        _: 'chatAdminRights',
        pFlags: {}
    };
    value === null || value === void 0 ? void 0 : value.split(/[+ ]/).forEach((name) => {
        const flag = BOT_ADMIN_RIGHTS_BY_LINK_NAME[name];
        if (flag) {
            rights.pFlags[flag] = true;
        }
    });
    return rights;
}
