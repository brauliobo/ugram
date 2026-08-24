import { createResource, Show } from 'solid-js';
import classNames from '@helpers/string/classNames';
import { PeerTitleTsx } from '@components/peerTitleTsx';
import stylesCommon from '@components/chat/bubbles/service.module.scss';
import styles from '@components/chat/bubbles/unknownUser.module.scss';
import { I18nTsx } from '@helpers/solid/i18n';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { getCountryEmoji } from '@vendor/emoji';
import I18n from '@lib/langPack';
import { monthsLocalized } from '@helpers/date';
import { IconTsx } from '@components/iconTsx';
import formatDuration from '@helpers/formatDuration';
import { wrapFormattedDuration } from '@components/wrappers/wrapDuration';
import rootScope from '@lib/rootScope';
import appSidebarRight from '@components/sidebarRight';
import { StackedAvatarsTsx } from '@components/stackedAvatars';
import { wrapAdaptiveCustomEmoji } from '@components/wrappers/customEmojiSimple';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
export function UnknownUserBubble(props) {
    var _a, _b, _c, _d, _e, _f;
    const countryName = () => {
        var _a;
        const country = I18n.countriesList.find((it) => it.iso2 === props.peerSettings.phone_country);
        return (_a = country === null || country === void 0 ? void 0 : country.name) !== null && _a !== void 0 ? _a : country === null || country === void 0 ? void 0 : country.default_name;
    };
    const registrationDate = () => {
        const m = props.peerSettings.registration_month.match(/^(\d{2})\.(\d{4})$/);
        if (!m)
            return props.peerSettings.registration_month;
        const [, month, year] = m;
        return monthsLocalized[Number(month) - 1] + ' ' + year;
    };
    const [commonChats] = createResource(() => {
        if (!props.userFull.common_chats_count)
            return;
        return rootScope.managers.appUsersManager.getCommonChats(props.peerId.toUserId(), 3, 0);
    });
    const Footer = (props) => {
        return (<div class={/* @once */styles.footer}>
        <span class={/* @once */styles.footerIcon}>{props.icon}</span>
        <span class={/* @once */styles.footerText}>{props.text}</span>
      </div>);
    };
    return (<Show when={((_a = props.peerSettings) === null || _a === void 0 ? void 0 : _a.phone_country) || ((_b = props.peerSettings) === null || _b === void 0 ? void 0 : _b.registration_month)}>
      <div class={/* @once */styles.spacerTop}/>
      <div class={/* @once */classNames(stylesCommon.addon, styles.bubble)}>
        <div class={/* @once */styles.head}>
          <PeerTitleTsx peerId={props.peerId} class={/* @once */styles.peerTitle}/>
          {!props.user.pFlags.contact && (<I18nTsx class={/* @once */styles.notAContact} key="UnknownUserNotAContact"/>)}
        </div>
        <div class={/* @once */styles.table}>
          <div class={/* @once */styles.tableLeft}>
            {props.peerSettings.phone_country && <I18nTsx key="UnknownUserPhoneNumber"/>}
            {props.peerSettings.registration_month && <I18nTsx key="UnknownUserRegistrationDate"/>}
            {props.userFull.common_chats_count && <I18nTsx key="UnknownUserSharedGroups"/>}
          </div>
          <div class={/* @once */styles.tableRight}>
            {props.peerSettings.phone_country && (<div class={/* @once */styles.phoneCountry}>
                {wrapEmojiText(getCountryEmoji(props.peerSettings.phone_country))}
                {countryName()}
              </div>)}
            {props.peerSettings.registration_month && registrationDate()}
            {props.userFull.common_chats_count && (<div class={/* @once */styles.commonChats} onClick={() => {
                appSidebarRight.toggleSidebar(true);
            }}>
                <I18nTsx key="RequestPeer.MultipleLimit.Groups" args={String(props.userFull.common_chats_count)}/>
                <StackedAvatarsTsx peerIds={(_d = (_c = commonChats()) === null || _c === void 0 ? void 0 : _c.chats.map((chat) => chat.id.toPeerId(true))) !== null && _d !== void 0 ? _d : []} avatarSize={18}/>
                <IconTsx class={styles.commonChatsArrow} icon="next"/>
              </div>)}
          </div>
        </div>
        {!props.user.pFlags.verified && !props.user.pFlags.support && !props.user.bot_verification_icon && (<Footer icon={<IconTsx icon="info2"/>} text={<I18nTsx key="UnknownUserUnofficial"/>}/>)}
        {props.user.bot_verification_icon && (<Footer icon={wrapAdaptiveCustomEmoji({
                docId: props.user.bot_verification_icon,
                size: 32,
                as: 'span',
                wrapOptions: {
                    textColor: 'white'
                }
            }).container} text={wrapRichText(props.userFull.bot_verification.description)}/>)}
      </div>

      <div class={/* @once */styles.spacerBottom}/>

      {((_e = props.peerSettings) === null || _e === void 0 ? void 0 : _e.name_change_date) && (<div class={/* @once */classNames(stylesCommon.text, styles.text)}>
          <I18nTsx key="UnknownUserName" args={[wrapFormattedDuration(formatDuration((Date.now() - props.peerSettings.name_change_date * 1000) / 1000, 1))]}/>
        </div>)}

      {((_f = props.peerSettings) === null || _f === void 0 ? void 0 : _f.photo_change_date) && (<div class={/* @once */classNames(stylesCommon.text, styles.text)}>
          <I18nTsx key="UnknownUserPhoto" args={[wrapFormattedDuration(formatDuration((Date.now() - props.peerSettings.photo_change_date * 1000) / 1000, 1))]}/>
        </div>)}
    </Show>);
}
