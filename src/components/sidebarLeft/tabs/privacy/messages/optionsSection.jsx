var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Transition } from 'solid-transition-group';
import anchorCallback from '@helpers/dom/anchorCallback';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import Section from '@components/section';
import StaticRadio from '@components/staticRadio';
import { MessagesPrivacyOption, TRANSITION_TIME } from '@components/sidebarLeft/tabs/privacy/messages/config';
const DEFAULT_STARS_AMOUNT = 10;
const OptionsSection = (props) => {
    const { PopupPremium, i18n, toastNew, hideToast, Row, usePremium } = useHotReloadGuard();
    const isPremium = usePremium();
    const handlePremiumOptionClick = (callback) => () => {
        if (isPremium())
            return callback();
        toastNew({
            langPackKey: 'PrivacySettings.Messages.PremiumError',
            langPackArguments: [
                anchorCallback(() => {
                    hideToast();
                    PopupPremium.show({
                        feature: 'message_privacy'
                    });
                })
            ]
        });
    };
    const caption = (<Transition mode="outin" onEnter={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            yield el.animate({ opacity: [0, 1] }, { duration: TRANSITION_TIME }).finished;
            done();
        })} onExit={(el, done) => __awaiter(void 0, void 0, void 0, function* () {
            const promise = el.animate({ opacity: [1, 0] }, { duration: TRANSITION_TIME }).finished;
            props.onExitAnimationPromise(promise);
            yield promise;
            done();
        })}>
      {!props.isPaid ?
            i18n('Privacy.MessagesInfo', [anchorCallback(() => void PopupPremium.show())]) :
            i18n('PaidMessages.ChargeForMessagesDescription')}
    </Transition>);
    return (<Section name="PrivacyMessagesTitle" caption={caption}>
      <Row clickable={() => {
            props.setStore('option', MessagesPrivacyOption.Everybody);
        }}>
        <Row.CheckboxField>
          <StaticRadio floating checked={props.store.option === MessagesPrivacyOption.Everybody}/>
        </Row.CheckboxField>
        <Row.Title>{i18n('PrivacySettingsController.Everbody')}</Row.Title>
      </Row>
      <Row clickable={handlePremiumOptionClick(() => {
            props.setStore('option', MessagesPrivacyOption.ContactsAndPremium);
        })}>
        {isPremium() && (<Row.CheckboxField>
            <StaticRadio floating checked={props.store.option === MessagesPrivacyOption.ContactsAndPremium}/>
          </Row.CheckboxField>)}
        {!isPremium() && <Row.Icon icon="premium_lock"/>}
        <Row.Title>{i18n('Privacy.ContactsAndPremium')}</Row.Title>
      </Row>
      <Row clickable={handlePremiumOptionClick(() => {
            props.setStore(prev => ({
                option: MessagesPrivacyOption.Paid,
                stars: prev.stars || DEFAULT_STARS_AMOUNT
            }));
        })}>
        {isPremium() && (<Row.CheckboxField>
            <StaticRadio floating checked={props.isPaid}/>
          </Row.CheckboxField>)}
        {!isPremium() && <Row.Icon icon="premium_lock"/>}
        <Row.Title>{i18n('PaidMessages.ChargeForMessages')}</Row.Title>
      </Row>
    </Section>);
};
export default OptionsSection;
