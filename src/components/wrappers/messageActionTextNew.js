import wrapMessageActionTextNewUnsafe from '@components/wrappers/messageActionTextNewUnsafe';
export default async function wrapMessageActionTextNew(options) {
        try {
            return await wrapMessageActionTextNewUnsafe(options);
        }
        catch (err) {
            console.error('wrapMessageActionTextNewUnsafe error:', err);
            return options.plain ? '' : document.createElement('span');
        }
    }
