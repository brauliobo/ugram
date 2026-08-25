import createBirthdaySuggestions from '@components/sidebarLeft/birthdaySuggestions';
import createEmailSetupSuggestion from '@components/sidebarLeft/emailSetupSuggestion';
import createFrozenSuggestion from '@components/sidebarLeft/frozenSuggestion';
import createNotificationsSuggestion from '@components/sidebarLeft/notificationsSuggestion';
import createPasskeySetupSuggestion from '@components/sidebarLeft/passkeySetupSuggestion';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';
import selectPendingSuggestion from '@components/sidebarLeft/selectPendingSuggestion';
import Animated from '@helpers/solid/animations';
import useBotConnectionReviews from '@helpers/solid/useBotConnectionReviews';
import {mountChatAutomationConnectionReview} from '@components/sidebarLeft/chatAutomationConnectionReview';
import {createEffect, createMemo, createSignal, onCleanup, onMount} from 'solid-js';
import {render} from 'solid-js/web';
function BotConnectionReviewSuggestion() {
    let host;
    let unmount;
    onMount(() => unmount = mountChatAutomationConnectionReview(host));
    onCleanup(() => unmount === null || unmount === void 0 ? void 0 : unmount());
    return <div ref={host}/>;
}
export function renderPendingSuggestion(toElement) {
    toElement.classList.add(styles.container);
    render(() => {
        const [birthdayVersion, setBirthdayVersion] = createSignal(0);
        const birthdaySuggestions = createBirthdaySuggestions({onDestroy: onCleanup});
        const unsubscribeBirthdays = birthdaySuggestions.subscribe(() => setBirthdayVersion((value) => value + 1));
        onCleanup(unsubscribeBirthdays);
        const birthdayAvailable = (available) => () => {
            birthdayVersion();
            return available();
        };
        const suggestions = {
            frozen: createFrozenSuggestion(),
            notifications: createNotificationsSuggestion(),
            passkey: createPasskeySetupSuggestion(),
            birthdayContacts: {
                ...birthdaySuggestions.contacts,
                available: birthdayAvailable(birthdaySuggestions.contacts.available)
            },
            birthdaySetup: {
                ...birthdaySuggestions.setup,
                available: birthdayAvailable(birthdaySuggestions.setup.available)
            }
        };
        createEmailSetupSuggestion();
        const [element, setElement] = createSignal();
        const botConnectionReviews = useBotConnectionReviews();
        const suggestionConstructor = createMemo(() => {
            if(botConnectionReviews().length) {
                return BotConnectionReviewSuggestion;
            }
            const type = selectPendingSuggestion({
                frozen: suggestions.frozen.available(),
                notifications: suggestions.notifications.available(),
                passkey: suggestions.passkey.available(),
                birthdayContacts: suggestions.birthdayContacts.available(),
                birthdaySetup: suggestions.birthdaySetup.available()
            });
            return type ? suggestions[type].component : undefined;
        });
        createEffect(() => {
            const constructor = suggestionConstructor();
            const element = constructor ? (<div class={styles.suggestionContainer}>{constructor()}</div>) : undefined;
            setElement(element);
        });
        createEffect(() => {
            document.body.classList.toggle('has-pending-suggestion', !!element());
        });
        return (<Animated type="grow-height" appear mode="add-remove" noItemClass>
        {element()}
      </Animated>);
    }, toElement);
}
