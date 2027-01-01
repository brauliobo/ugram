import { MOUNT_CLASS_TO } from '@config/debug';
export const getOldDatabaseState = () => ({
    name: `tweb`,
    version: 7,
    stores: [
        {
            name: 'session'
        },
        {
            name: 'stickerSets'
        },
        {
            name: 'users'
        },
        {
            name: 'chats'
        },
        {
            name: 'dialogs'
        },
        {
            name: 'messages'
        }
    ]
});
export const getCommonDatabaseState = () => ({
    name: `tweb-common`,
    version: 8,
    stores: [
        {
            name: 'session'
        },
        {
            name: 'localStorage', // not used (
            encryptedName: 'localStorage__encrypted'
        }
    ]
});
export const getDatabaseState = (accountNumber) => ({
    name: `tweb-account-${accountNumber}`,
    version: 11,
    stores: [
        {
            name: 'session',
            encryptedName: 'session__encrypted'
        },
        {
            name: 'stickerSets',
            encryptedName: 'stickerSets__encrypted'
        },
        {
            name: 'users',
            encryptedName: 'users__encrypted'
        },
        {
            name: 'chats',
            encryptedName: 'chats__encrypted'
        },
        {
            name: 'dialogs',
            encryptedName: 'dialogs__encrypted'
        },
        {
            name: 'messages',
            encryptedName: 'messages__encrypted'
        },
        {
            name: 'webapp',
            encryptedName: 'webapp__encrypted'
        },
        {
            name: 'secretChats',
            encryptedName: 'secretChats__encrypted'
        },
        {
            name: 'ugramVault',
            encryptedName: 'ugramVault__encrypted'
        }
    ]
});
MOUNT_CLASS_TO.getDatabaseState = getDatabaseState;
