var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AutoHeight } from '@components/autoHeight';
import ripple from '@components/ripple';
import { keepMe } from '@helpers/keepMe';
import { I18nTsx } from '@helpers/solid/i18n';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createSignal } from 'solid-js';
import styles from './bodyContent.module.scss';
import { useAiEditorPopupContext } from './context';
import { Divider, Original, Result, useTransitionGroupWhenMeasured } from './parts';
import { previewStyles } from '@components/popups/previewCard';
keepMe(ripple);
export const TranslateTab = (props) => {
    const { usePeerTranslation, pickLanguage } = useHotReloadGuard();
    const { peerId, text: originalText } = useAiEditorPopupContext();
    const peerTranslation = usePeerTranslation(peerId);
    const [emojify, setEmojify] = createSignal(false);
    const [language, setLanguage] = createSignal(peerTranslation.language());
    const { Wrapper, onMeasured } = useTransitionGroupWhenMeasured();
    const onLanguageClick = () => __awaiter(void 0, void 0, void 0, function* () {
        const lang = yield pickLanguage(false);
        setLanguage(lang);
        peerTranslation.setLanguage(lang);
    });
    return (<AutoHeight outerClass={styles.tabContent}>
      <Wrapper>
        <Original isAppearing={props.isAppearing} text={originalText} onMeasured={onMeasured}/>
        <Divider />
        <Result isAppearing={props.isAppearing} overrideTitle={<I18nTsx class={previewStyles.resultTitle} key='AiEditor.TranslateTo' args={[
                <span class={previewStyles.resultLanguage} use:ripple onClick={onLanguageClick}>
                  <I18nTsx key={`Language.${language()}`}/>
                </span>
            ]}/>} emojify={emojify()} onEmojify={() => setEmojify(!emojify())} composeMessageWithAiArgs={{
            text: originalText,
            translateTo: language(),
            emojify: emojify()
        }}/>
      </Wrapper>
    </AutoHeight>);
};
