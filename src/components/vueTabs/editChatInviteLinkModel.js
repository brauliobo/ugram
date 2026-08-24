var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
function sameOptionalNumber(first, second) {
    return (first || 0) === (second || 0);
}
export function normalizeEditChatInviteLinkDraft(draft) {
    const title = draft.title.trim();
    const usageLimit = draft.usageLimit && draft.usageLimit > 0 ? Math.min(9999, Math.floor(draft.usageLimit)) : undefined;
    const stars = draft.stars && draft.stars > 0 ? Math.floor(draft.stars) : undefined;
    return {
        title,
        expireDate: draft.expireDate && draft.expireDate > 0 ? Math.floor(draft.expireDate) : undefined,
        usageLimit,
        requestNeeded: !!draft.requestNeeded,
        stars
    };
}
export function getEditChatInviteLinkInitialDraft(invite) {
    var _a;
    return {
        title: (invite === null || invite === void 0 ? void 0 : invite.title) || '',
        expireDate: invite === null || invite === void 0 ? void 0 : invite.expire_date,
        usageLimit: (invite === null || invite === void 0 ? void 0 : invite.usage_limit) ? Math.max(1, Number(invite.usage_limit) - Number(invite.usage || 0)) : undefined,
        requestNeeded: !!(invite === null || invite === void 0 ? void 0 : invite.pFlags.request_needed),
        stars: ((_a = invite === null || invite === void 0 ? void 0 : invite.subscription_pricing) === null || _a === void 0 ? void 0 : _a.amount) === undefined ? undefined : Number(invite.subscription_pricing.amount)
    };
}
export function createEditChatInviteLinkController(options) {
    const initialDraft = getEditChatInviteLinkInitialDraft(options.payload.invite);
    let disposed = false;
    let saving = false;
    return {
        getDraft: () => (Object.assign({}, initialDraft)),
        getInitialDraft: () => (Object.assign({}, initialDraft)),
        isDirty(draft) {
            const normalized = normalizeEditChatInviteLinkDraft(draft);
            return normalized.title !== initialDraft.title ||
                !sameOptionalNumber(normalized.expireDate, initialDraft.expireDate) ||
                !sameOptionalNumber(normalized.usageLimit, initialDraft.usageLimit) ||
                normalized.requestNeeded !== initialDraft.requestNeeded ||
                !sameOptionalNumber(normalized.stars, initialDraft.stars);
        },
        save(draft) {
            return __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                if (disposed || saving)
                    return undefined;
                const normalized = normalizeEditChatInviteLinkDraft(draft);
                if (!normalized.title && !options.payload.invite)
                    return undefined;
                saving = true;
                try {
                    let exported;
                    if (options.payload.invite) {
                        const result = yield options.managers.appChatInvitesManager.editExportedChatInvite({
                            chatId: options.payload.chatId,
                            link: options.payload.invite.link,
                            expireDate: normalized.expireDate,
                            requestNeeded: normalized.requestNeeded,
                            title: normalized.title,
                            usageLimit: normalized.usageLimit
                        });
                        exported = result.invite;
                    }
                    else {
                        exported = yield options.managers.appChatInvitesManager.exportChatInvite({
                            chatId: options.payload.chatId,
                            expireDate: normalized.expireDate,
                            requestNeeded: normalized.requestNeeded,
                            title: normalized.title,
                            usageLimit: normalized.usageLimit,
                            stars: normalized.stars
                        });
                    }
                    if (disposed || (exported === null || exported === void 0 ? void 0 : exported._) !== 'chatInviteExported')
                        return undefined;
                    yield ((_a = options.onFinish) === null || _a === void 0 ? void 0 : _a.call(options, exported));
                    (_b = options.close) === null || _b === void 0 ? void 0 : _b.call(options);
                    return exported;
                }
                catch (error) {
                    (_c = options.onError) === null || _c === void 0 ? void 0 : _c.call(options, error);
                    return undefined;
                }
                finally {
                    saving = false;
                }
            });
        },
        dispose() {
            disposed = true;
        }
    };
}
export function getExpireDateFromHours(hours, now = Math.floor(Date.now() / 1000)) {
    return hours > 0 ? now + Math.floor(hours * 3600) : undefined;
}
