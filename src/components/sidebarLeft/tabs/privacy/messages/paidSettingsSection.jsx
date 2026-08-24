var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Show } from 'solid-js';
import { Transition } from 'solid-transition-group';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import Section from '@components/section';
import { useSuperTab } from '@components/solidJsTabs/superTabProvider';
import { TRANSITION_TIME } from '@components/sidebarLeft/tabs/privacy/messages/config';
import StarRangeInput from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput';
import useStarsCommissionAndWithdrawalPrice from '@components/sidebarLeft/tabs/privacy/messages/useStarsCommissionAndWithdrawalPrice';
const PaidSettingsSection = (props) => {
    const [tab, { AppAddMembersTab }] = useSuperTab();
    const { i18n, join, Row } = useHotReloadGuard();
    const { commissionPercents, willReceiveDollars } = useStarsCommissionAndWithdrawalPrice(() => props.store.stars);
    const onExceptionsClick = () => {
        tab.slider.createTab(AppAddMembersTab).open({
            type: 'privacy',
            skippable: true,
            title: 'PaidMessages.RemoveFee',
            placeholder: 'PrivacyModal.Search.Placeholder',
            takeOut: (newPeerIds) => {
                props.setStore('chosenPeers', newPeerIds);
            },
            selectedPeerIds: [...props.store.chosenPeers]
        });
    };
    const chosenPeersLabel = () => {
        if (!props.store.chosenPeers.length)
            return i18n('PrivacySettingsController.AddUsers');
        const { users, chats } = props.chosenPeersByType;
        return join([
            users.length ? i18n('Users', [users.length]) : null,
            chats.length ? i18n('Chats', [chats.length]) : null
        ].filter(Boolean), false);
    };
    return (<Transition onEnter={(_el, done) => __awaiter(void 0, void 0, void 0, function* () {
            const el = _el;
            el.style.opacity = '0';
            yield props.exitAnimationPromise;
            yield el.animate({ opacity: [0, 1] }, { duration: TRANSITION_TIME }).finished;
            el.style.removeProperty('opacity');
            done();
        })} onExit={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            yield el.animate({ opacity: [1, 0] }, { duration: TRANSITION_TIME }).finished;
            done();
        })}>
      <Show when={props.isPaid}>
        <div>
          <Section name="PaidMessages.SetPrice" caption="PaidMessages.SetPriceDescription" captionArgs={[
            commissionPercents(),
            willReceiveDollars()
        ]}>
            <StarRangeInput value={props.store.stars} onChange={props.setStore.bind(null, 'stars')}/>
          </Section>

          <Section name="PrivacyExceptions" caption="PaidMessages.RemoveFeeDescription">
            <Row clickable={onExceptionsClick}>
              <Row.Title>{i18n('PaidMessages.RemoveFee')}</Row.Title>
              <Row.RightContent><span class="primary">{chosenPeersLabel()}</span></Row.RightContent>
            </Row>
          </Section>
        </div>
      </Show>
    </Transition>);
};
export default PaidSettingsSection;
