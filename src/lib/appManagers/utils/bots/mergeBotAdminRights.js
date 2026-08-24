import { BOT_ADMIN_RIGHTS } from '@appManagers/utils/bots/constants';
export default function mergeBotAdminRights(...values) {
    const rights = {
        _: 'chatAdminRights',
        pFlags: {}
    };
    BOT_ADMIN_RIGHTS.forEach((flag) => {
        if (values.some((value) => value === null || value === void 0 ? void 0 : value.pFlags[flag])) {
            rights.pFlags[flag] = true;
        }
    });
    return rights;
}
