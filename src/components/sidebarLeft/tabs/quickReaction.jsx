var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { onMount } from 'solid-js';
import RadioField from '@components/radioField';
import Row, { RadioFormFromRows } from '@components/row';
import Section from '@components/section';
import rootScope from '@lib/rootScope';
import wrapStickerToRow from '@components/wrappers/stickerToRow';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { usePromiseCollector } from '@components/solidJsTabs/promiseCollector';
const QuickReaction = () => {
    const [tab] = useSuperTab();
    const promiseCollector = usePromiseCollector();
    let containerEl;
    onMount(() => {
        tab.container.classList.add('quick-reaction-container');
    });
    promiseCollector.collect((() => __awaiter(void 0, void 0, void 0, function* () {
        const [quickReaction, availableReactions] = yield Promise.all([
            rootScope.managers.appReactionsManager.getQuickReaction(),
            rootScope.managers.appReactionsManager.getAvailableReactions()
        ]);
        const reactions = availableReactions.filter((reaction) => !reaction.pFlags.inactive);
        const name = 'quick-reaction';
        const rows = reactions.map((availableReaction) => {
            const radioField = new RadioField({
                name,
                text: availableReaction.title,
                value: availableReaction.reaction,
                alignRight: true
            });
            const row = new Row({
                radioField,
                havePadding: true
            });
            radioField.main.classList.add('quick-reaction-title');
            wrapStickerToRow({
                row,
                doc: availableReaction.static_icon,
                size: 'small'
            });
            if (availableReaction.reaction === quickReaction.reaction) {
                radioField.setValueSilently(true);
            }
            return row;
        });
        const form = RadioFormFromRows(rows, (value) => {
            rootScope.managers.appReactionsManager.setDefaultReaction({ _: 'reactionEmoji', emoticon: value });
        });
        containerEl.replaceChildren(form);
    }))());
    return (<Section>
      <div ref={containerEl}/>
    </Section>);
};
export default QuickReaction;
