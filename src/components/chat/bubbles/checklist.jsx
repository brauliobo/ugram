var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import { I18nTsx } from '@helpers/solid/i18n';
import styles from '@components/chat/bubbles/checklist.module.scss';
import CheckboxFieldTsx from '@components/checkboxFieldTsx';
import cancelEvent from '@helpers/dom/cancelEvent';
import rootScope from '@lib/rootScope';
import { AvatarNewTsx } from '@components/avatarNew';
import classNames from '@helpers/string/classNames';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import { IconTsx } from '@components/iconTsx';
import { wrapEmojiTextWithEntities } from '@lib/richTextProcessor/wrapEmojiText';
import PopupPremium from '@components/popups/premium';
import { toastNew } from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { ConfettiContainer } from '@components/confetti';
import getPeerId from '@appManagers/utils/peers/getPeerId';
export function ChecklistBubble(props) {
    var _a, _b;
    const [checklist, setChecklist] = createStore(props.message.media);
    createEffect(on(() => props.message.media, (value) => {
        setChecklist(reconcile(value));
    }));
    let confetti;
    const completionsById = createMemo(() => {
        var _a;
        const results = {};
        for (const item of (_a = checklist.completions) !== null && _a !== void 0 ? _a : []) {
            results[item.id] = item;
        }
        return results;
    });
    const isFullyCompleted = createMemo(() => {
        return checklist.todo.list.every((item) => completionsById()[item.id]);
    });
    createEffect(on(isFullyCompleted, (value, prev) => {
        if (value && !prev) {
            confetti.create({
                mode: 'poppers',
                size: 4,
                speedScale: 0.6,
                count: 50
            });
        }
    }, { defer: true }));
    const isGroupChecklist = checklist.todo.pFlags.others_can_complete;
    const isReadonly = props.message.fwd_from || !props.out && !isGroupChecklist;
    function handleClick(id) {
        return __awaiter(this, void 0, void 0, function* () {
            if (props.message.fwd_from) {
                toastNew({
                    langPackKey: 'ChecklistReadonlyForwarded'
                });
                return;
            }
            if (isReadonly) {
                toastNew({
                    langPackKey: 'ChecklistReadonlyPersonal',
                    langPackArguments: [
                        yield wrapPeerTitle({ peerId: props.message.fromId })
                    ]
                });
                return;
            }
            if (!rootScope.premium) {
                PopupPremium.show();
                return;
            }
            const wasCompleted = completionsById()[id];
            rootScope.managers.appMessagesManager.updateTodo({
                peerId: props.chat.peerId,
                mid: props.message.mid,
                taskId: id,
                action: wasCompleted ? 'uncomplete' : 'complete'
            });
        });
    }
    return (<div class={styles.wrap}>
      <ConfettiContainer ref={confetti} class={styles.confetti}/>
      <div class={styles.title}>
        {wrapEmojiTextWithEntities(checklist.todo.title)}
      </div>
      <I18nTsx key={isGroupChecklist ? 'GroupChecklist' : 'Checklist'} class={styles.subtitle}/>
      <div class={styles.list}>
        <For each={checklist.todo.list}>
          {(item) => {
            const [completedById, setCompletedById] = createSignal(0);
            createEffect(() => {
                const completion = completionsById()[item.id];
                if (completion) {
                    setCompletedById(getPeerId(completion.completed_by));
                }
            });
            return (<div class={classNames(styles.item, isReadonly ? styles.itemReadonly : styles.itemClickable, completionsById()[item.id] && styles.itemCompleted)} onClick={(evt) => {
                    cancelEvent(evt);
                    handleClick(item.id);
                }} data-checklist-item-id={item.id}>
                {isReadonly ? (<div class={styles.itemIcon}>
                    {completionsById()[item.id] ? (<IconTsx icon='check1'/>) : (<div class={styles.itemIconDot}/>)}
                  </div>) : (<div class={styles.itemCheckbox}>
                    <CheckboxFieldTsx checked={Boolean(completionsById()[item.id])}/>
                    <AvatarNewTsx peerId={completedById()} size={22}/>
                  </div>)}
                <div class={styles.itemTitle}>
                  <span class={styles.itemTitleText}>{wrapEmojiTextWithEntities(item.title)}</span>
                  <Show when={isGroupChecklist && completionsById()[item.id]} keyed>
                    {(it) => (<PeerTitleTsx class={styles.itemCompletedBy} peerId={getPeerId(it.completed_by)} onlyFirstName/>)}
                  </Show>
                </div>
              </div>);
        }}
        </For>
      </div>
      <div class={styles.completed}>
        <I18nTsx key="ChecklistCompleted" args={[String((_b = (_a = checklist.completions) === null || _a === void 0 ? void 0 : _a.length) !== null && _b !== void 0 ? _b : 0), String(checklist.todo.list.length)]}/>
      </div>
    </div>);
}
