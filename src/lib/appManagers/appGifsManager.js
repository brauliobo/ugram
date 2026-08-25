import findAndSplice from '@helpers/array/findAndSplice';
import assumeType from '@helpers/assumeType';
import { NULL_PEER_ID } from '@appManagers/constants';
import { AppManager } from '@appManagers/manager';
import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
// * used only until help.getConfig arrives with the real one
const GIF_SEARCH_USERNAME = 'gif';
export default class AppGifsManager extends AppManager {
    // private TEST_REFERENCE = false;
    after() {
        this.rootScope.addEventListener('user_auth', () => {
            this.rootScope.addEventListener('app_config', () => this.onGifsUpdated());
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateSavedGifs: () => this.onGifsUpdated()
        });
    }
    async onGifsUpdated() {
        const gifs = await this.getGifs(true);
        this.rootScope.dispatchEvent('gifs_updated', gifs);
    }
    getGifs(overwrite) {
        var _a;
        if (overwrite && Array.isArray(this.gifs)) {
            this.gifs = undefined;
        }
        return (_a = this.gifs) !== null && _a !== void 0 ? _a : (this.gifs = this.apiManager.invokeApi('messages.getSavedGifs').then((res) => {
            assumeType(res);
            const referenceContext = { type: 'savedGifs' };
            this.gifs = res.gifs.map((doc) => {
                // if(this.TEST_REFERENCE) {
                //   (doc as Document.document).file_reference[0] = 5;
                // }
                return this.appDocsManager.saveDoc(doc, referenceContext);
            }).filter(Boolean);
            // this.TEST_REFERENCE = false;
            return this.gifs;
        }));
    }
    async searchGifs(query, nextOffset) {
        // * the bot that answers GIF search is named by the server config, it is not always @gif
        const config = await this.apiManager.getConfig();
        const user = await this.appUsersManager.resolveUsername(config.gif_search_username || GIF_SEARCH_USERNAME);
        const gifBotPeerId = user.id.toPeerId(false);
        const { results, next_offset } = await this.appInlineBotsManager.getInlineResults(NULL_PEER_ID, gifBotPeerId, query, nextOffset);
        const documents = results
            .map((result) => result.document)
            .filter(Boolean);
        return { documents, nextOffset: next_offset };
    }
    /**
     * Moves the gif to the front of the saved ones — adding it when it is not among them — and
     * caps the list at the limit, reporting whether that pushed one out.
     */
    async unshiftGif(docId, unsave) {
        const [limit, gifs] = await Promise.all([
            this.apiManager.getLimit('gifs'),
            this.getGifs()
        ]);
        // resolved after the list, which is what saves the documents it is made of
        const doc = this.appDocsManager.getDoc(docId);
        findAndSplice(gifs, (_doc) => _doc.id === doc.id);
        let limitReached = false;
        if (!unsave) {
            gifs.unshift(doc);
            const spliced = gifs.splice(limit, gifs.length - limit);
            limitReached = spliced.length > 0;
        }
        this.rootScope.dispatchEvent('gifs_updated', gifs);
        return { doc, limitReached };
    }
    /**
     * Using a gif puts it back at the front of the saved ones, exactly like tdesktop's
     * Stickers::addSavedGif, Android's MediaDataController.addRecentGif and iOS' ApplyUpdateMessage
     * do for a gif that was just sent. Like them it stays local and asks for nothing: the server
     * reorders the list on its own and `updateSavedGifs` brings the result over.
     */
    async addRecentGif(docId) {
        var _a;
        const gifs = await this.getGifs();
        const doc = this.appDocsManager.getDoc(docId);
        if (!doc || ((_a = gifs[0]) === null || _a === void 0 ? void 0 : _a.id) === doc.id) {
            return;
        }
        await this.unshiftGif(docId);
    }
    async saveGif(docId, unsave) {
        const { doc, limitReached } = await this.unshiftGif(docId, unsave);
        this.rootScope.dispatchEvent('gif_updated', { saved: !unsave, document: doc, limitReached });
        return this.apiManager.invokeApi('messages.saveGif', {
            id: getDocumentInput(doc),
            unsave
        }).then(() => {
            if (unsave) {
                this.onGifsUpdated();
            }
        });
    }
}
