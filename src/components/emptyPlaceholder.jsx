var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import wrapLocalSticker from '@components/wrappers/localSticker';
import { createRoot } from 'solid-js';
export default function emptyPlaceholder(_a) {
    return __awaiter(this, arguments, void 0, function* ({ middleware, title, description, hide, assetName = 'UtyanSearch', width = 140, height = 140, isFullSize }) {
        const { container, promise } = yield wrapLocalSticker({
            width,
            height,
            assetName,
            middleware,
            loop: true
        });
        if (!middleware()) {
            return;
        }
        yield promise;
        if (!middleware()) {
            return;
        }
        container.classList.add('selector-empty-placeholder-sticker');
        let ret;
        createRoot((disposer) => {
            middleware.onClean(disposer);
            ret = (<div class="selector-empty-placeholder" classList={{ 'hide': hide(), 'is-full': isFullSize }}>
        {container}
        <div class="selector-empty-placeholder-title">
          {title()}
        </div>
        {description() && (<div class="selector-empty-placeholder-description">
            {description()}
          </div>)}
      </div>);
        });
        return ret;
    });
}
