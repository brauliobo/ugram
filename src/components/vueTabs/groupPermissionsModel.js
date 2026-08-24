var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deepEqual from '@helpers/object/deepEqual';
const EMPTY_SNAPSHOT = (chatId) => ({
    chatId,
    isChannel: false,
    isReady: false,
    isSaving: false,
    hasChanges: false,
    slowModeSeconds: 0,
    paidMessageStars: 0,
    exceptionCount: 0,
    showBoosters: false,
    showConversion: false
});
export function createGroupPermissionsController(options) {
    const listeners = new Set();
    let snapshot = EMPTY_SNAPSHOT(options.payload.chatId);
    let initial = { slowModeSeconds: 0, paidMessageStars: 0 };
    let currentChatId = options.payload.chatId;
    let permissions;
    let slowMode;
    let boosters;
    let exceptions;
    let migrationUnsubscribe;
    let disposed = false;
    let started = false;
    const emit = () => {
        listeners.forEach((listener) => listener(snapshot));
    };
    const setSnapshot = (next) => {
        snapshot = Object.assign(Object.assign({}, snapshot), next);
        emit();
    };
    const getCurrent = () => ({
        rights: permissions === null || permissions === void 0 ? void 0 : permissions.takeOut(),
        slowModeSeconds: (slowMode === null || slowMode === void 0 ? void 0 : slowMode.getValue()) || 0,
        paidMessageStars: snapshot.paidMessageStars,
        boostersUnrestrict: boosters === null || boosters === void 0 ? void 0 : boosters.getValue()
    });
    const updateChanges = () => {
        const current = getCurrent();
        setSnapshot({
            hasChanges: !deepEqual(current.rights, initial.rights) ||
                current.slowModeSeconds !== initial.slowModeSeconds ||
                current.paidMessageStars !== initial.paidMessageStars ||
                current.boostersUnrestrict !== initial.boostersUnrestrict,
            showBoosters: snapshot.isChannel && !!current.slowModeSeconds
        });
    };
    const isAlive = () => !disposed && options.tab.middleware();
    const start = (hosts) => __awaiter(this, void 0, void 0, function* () {
        if (started || disposed)
            return;
        started = true;
        try {
            const [chat, chatFull, config] = yield Promise.all([
                options.managers.appChatsManager.getChat(currentChatId),
                options.managers.appProfileManager.getChatFull(currentChatId),
                options.managers.getAppConfig()
            ]);
            if (!isAlive())
                return;
            const isChannel = chat._ === 'channel';
            const full = chatFull;
            const initialSlowMode = isChannel ? full.slowmode_seconds || 0 : 0;
            const initialPaidStars = isChannel ? +chat.send_paid_messages_stars || 0 : 0;
            const initialBoosters = isChannel ? full.boosts_unrestrict : undefined;
            const channel = chat;
            const participantsCount = full.participants_count || channel.participants_count || 0;
            const showConversion = isChannel && !!channel.pFlags.creator && !!channel.pFlags.megagroup &&
                !channel.pFlags.gigagroup && participantsCount >= (+config.megagroup_size_max || 0) - 1000;
            permissions = options.bridges.createPermissions({
                chatId: currentChatId,
                appendTo: hosts.permissions,
                onChange: updateChanges
            });
            slowMode = options.bridges.createRange({
                appendTo: hosts.slowMode,
                initialValue: initialSlowMode,
                values: [0, 5, 10, 30, 60, 300, 900, 3600],
                onValue: (value) => {
                    setSnapshot({ slowModeSeconds: value || 0 });
                    updateChanges();
                }
            });
            if (isChannel) {
                boosters = options.bridges.createRange({
                    appendTo: hosts.boosters,
                    initialValue: initialBoosters,
                    values: [1, 2, 3, 4, 5],
                    allowDisable: true,
                    onValue: (value) => {
                        setSnapshot({ boostersUnrestrict: value });
                        updateChanges();
                    }
                });
            }
            exceptions = options.bridges.createExceptions({
                chatId: currentChatId,
                addTo: hosts.exceptionsAdd,
                listTo: hosts.exceptionsList,
                fields: () => permissions.fields,
                onCountChange: (count) => setSnapshot({ exceptionCount: count }),
                onOpen: (peerId) => {
                    void options.managers.appProfileManager.getParticipant(currentChatId, peerId)
                        .then((participant) => options.openPermissions(currentChatId, participant))
                        .catch(() => { });
                }
            });
            initial = {
                rights: permissions.takeOut(),
                slowModeSeconds: initialSlowMode,
                paidMessageStars: initialPaidStars,
                boostersUnrestrict: initialBoosters
            };
            setSnapshot({
                isChannel,
                isReady: true,
                slowModeSeconds: initialSlowMode,
                paidMessageStars: initialPaidStars,
                boostersUnrestrict: initialBoosters,
                showBoosters: isChannel && !!initialSlowMode,
                showConversion
            });
            migrationUnsubscribe = options.bridges.subscribeToMigration((from, to) => {
                if (currentChatId !== from || !isAlive())
                    return;
                currentChatId = to;
                exceptions === null || exceptions === void 0 ? void 0 : exceptions.setChatId(to);
                setSnapshot({ chatId: to });
            });
        }
        catch (error) {
            if (!disposed)
                setSnapshot({ error });
        }
    });
    const save = () => __awaiter(this, void 0, void 0, function* () {
        if (!snapshot.isReady || snapshot.isSaving || !snapshot.hasChanges)
            return false;
        setSnapshot({ isSaving: true });
        try {
            const current = getCurrent();
            if (!deepEqual(current.rights, initial.rights)) {
                yield options.managers.appChatsManager.editChatDefaultBannedRights(currentChatId, current.rights);
            }
            if (current.paidMessageStars !== initial.paidMessageStars) {
                yield options.managers.appChatsManager.updateChannelPaidMessagesPrice(currentChatId, current.paidMessageStars);
            }
            if (current.slowModeSeconds !== initial.slowModeSeconds) {
                yield options.bridges.handleChannelsTooMuch(() => options.managers.appChatsManager.toggleSlowMode(currentChatId, current.slowModeSeconds));
            }
            if (current.boostersUnrestrict !== initial.boostersUnrestrict) {
                yield options.managers.appChatsManager.setBoostsToUnblockRestrictions(currentChatId, current.boostersUnrestrict);
            }
            initial = current;
            setSnapshot({ isSaving: false, hasChanges: false });
            options.close();
            return true;
        }
        catch (error) {
            setSnapshot({ isSaving: false, error });
            throw error;
        }
    });
    return {
        start,
        subscribe(listener) {
            listeners.add(listener);
            listener(snapshot);
            return () => {
                listeners.delete(listener);
            };
        },
        getSnapshot: () => snapshot,
        setPaidMessageStars(stars) {
            setSnapshot({ paidMessageStars: Math.max(0, stars) });
            updateChanges();
        },
        setBoostersEnabled(enabled) {
            boosters === null || boosters === void 0 ? void 0 : boosters.setEnabled(enabled);
            setSnapshot({ boostersUnrestrict: boosters === null || boosters === void 0 ? void 0 : boosters.getValue() });
            updateChanges();
        },
        save,
        confirmOnClose() {
            return __awaiter(this, void 0, void 0, function* () {
                if (!snapshot.hasChanges || snapshot.isSaving)
                    return;
                yield save();
            });
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            migrationUnsubscribe === null || migrationUnsubscribe === void 0 ? void 0 : migrationUnsubscribe();
            permissions === null || permissions === void 0 ? void 0 : permissions.dispose();
            slowMode === null || slowMode === void 0 ? void 0 : slowMode.dispose();
            boosters === null || boosters === void 0 ? void 0 : boosters.dispose();
            exceptions === null || exceptions === void 0 ? void 0 : exceptions.dispose();
            listeners.clear();
        }
    };
}
