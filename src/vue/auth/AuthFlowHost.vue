<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {onMounted, onUnmounted, ref} from 'vue';
import Modes from '@config/modes';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import loadFonts from '@helpers/dom/loadFonts';
import {doubleRaf} from '@helpers/schedulers';
import pause from '@helpers/schedulers/pause';
import themeController from '@helpers/themeController';
import {getIconContent} from '@components/icon';
import {changeAccount} from '@lib/accounts/changeAccount';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import {getValidatedAccount} from '@lib/accounts/getValidatedAccount';
import sessionStorage from '@lib/sessionStorage';
import {bootstrapIm} from '@/pages/bootstrapIm';
import {navigateAuth, subscribeAuthNavigation} from '@/pages/authFlow';
import styles from '@/pages/authFlow.module.scss';
import AuthCodeCard from '@/vue/auth/AuthCodeCard.vue';
import EmailRecoverCard from '@/vue/auth/EmailRecoverCard.vue';
import PasswordCard from '@/vue/auth/PasswordCard.vue';
import SignImportCard from '@/vue/auth/SignImportCard.vue';
import SignInCard from '@/vue/auth/SignInCard.vue';
import SignQRCard from '@/vue/auth/SignQRCard.vue';
import SignUpCard from '@/vue/auth/SignUpCard.vue';
const props = defineProps({
    initialCard: {type: null, required: true}
});
const card = ref(props.initialCard);
const hostEl = ref(null);
const hostOpacity = ref(0);
const showBackButton = getCurrentAccount() !== 1;
const backIcon = getIconContent('back');
const themeIcon = getIconContent('darkmode_filled');
let unsubscribeNavigation;
function navigate(spec) {
    navigateAuth(spec);
}
function back() {
    return __awaiter(this, void 0, void 0, function* () {
        yield sessionStorage.set({should_animate_main: 1});
        const previousAccount = getValidatedAccount(yield sessionStorage.get('previous_account'));
        yield sessionStorage.delete('previous_account');
        const host = hostEl.value;
        if(host) {
            host.classList.add(styles.hostExit);
            yield doubleRaf();
            host.classList.add(styles.hostExiting);
            yield pause(200);
        }
        changeAccount(previousAccount);
    });
}
function toIm() {
    return __awaiter(this, void 0, void 0, function* () {
        if(Modes.test && window.__authE2EOnToIm) {
            window.__authE2EOnToIm();
            return;
        }
        var _a;
        (_a = hostEl.value) === null || _a === void 0 ? void 0 : _a.classList.add(styles.leaving);
        yield bootstrapIm();
    });
}
function toggleTheme(event) {
    var _a;
    const target = event.currentTarget;
    const icon = (_a = target.querySelector('.tgico')) !== null && _a !== void 0 ? _a : target;
    const rect = icon.getBoundingClientRect();
    themeController.switchTheme(undefined, {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2
    });
}
function runEnterSequence() {
    return __awaiter(this, void 0, void 0, function* () {
        const fontsPromise = loadFonts();
        const shouldAnimate = yield sessionStorage.get('should_animate_auth');
        const host = hostEl.value;
        if(!host)
            return;
        if(shouldAnimate) {
            yield sessionStorage.delete('should_animate_auth');
            host.classList.add(styles.hostEnter);
        }
        yield fontsPromise;
        if(!hostEl.value)
            return;
        host.style.opacity = '';
        hostOpacity.value = '';
        if(!shouldAnimate)
            return;
        yield pause(20);
        yield doubleRaf();
        if(!hostEl.value)
            return;
        host.classList.add(styles.hostEntering);
        yield pause(1000);
        if(!hostEl.value)
            return;
        host.classList.remove(styles.hostEnter, styles.hostEntering);
    });
}
onMounted(() => {
    unsubscribeNavigation = subscribeAuthNavigation((spec) => {
        card.value = spec;
    });
    void runEnterSequence();
});
onUnmounted(() => unsubscribeNavigation === null || unsubscribeNavigation === void 0 ? void 0 : unsubscribeNavigation());
</script>

<template lang="pug">
div#auth-pages.whole(:class="styles.host" ref="hostEl" :style="{opacity: hostOpacity}")
  button.btn-icon.back(:class="styles.closeButton" type="button" data-testid="auth-back-button" @click="back" v-if="showBackButton")
    span.tgico {{ backIcon }}
  button.btn-icon.darkmode_filled(:class="styles.themeButton" type="button" data-testid="auth-theme-button" @click="toggleTheme")
    span.tgico {{ themeIcon }}
  div.scrollable.scrollable-y(:class="[styles.scrollable, (!IS_TOUCH_SUPPORTED || IS_MOBILE_SAFARI) && 'no-scrollbar']")
    div(:class="[styles.placeholder, styles.placeholderTop]")
    div(:class="styles.cardsContainer")
      SignInCard(v-if="card.name === 'signIn'" @navigate="navigate" @to-im="toIm")
      AuthCodeCard(v-else-if="card.name === 'authCode'" :spec="card" @navigate="navigate" @to-im="toIm")
      PasswordCard(v-else-if="card.name === 'password'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignUpCard(v-else-if="card.name === 'signUp'" :spec="card" @navigate="navigate" @to-im="toIm")
      EmailRecoverCard(v-else-if="card.name === 'emailRecover'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignQRCard(v-else-if="card.name === 'signQR'" :spec="card" @navigate="navigate" @to-im="toIm")
      SignImportCard(v-else :spec="card" @navigate="navigate" @to-im="toIm")
    div(:class="styles.placeholder")
</template>
