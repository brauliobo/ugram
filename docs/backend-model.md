# Backend Model Mapping Reference

Provider-neutral entity readers and write-shape builders for UI code.
UI code treats backend entities as opaque and calls `backend.model.<domain>.<fn>(entity)`.

- Contract & kind constants: `src/backend/model/` (`kinds.js`, `input.js`, `coreContract.js`, `featureContracts.js`)
- Telegram implementation: `src/backends/telegram/model/`

## Participants and permissions

`chats.getParticipant` and `chats.getParticipants` return members with a `peerId`, a `ParticipantRole`, and optional
`adminRights` and `restrictions`. Participant updates carry `{chatPeerId, userPeerId, previous?, next?}`.
`AdminRights` uses `{kind: 'admin', flags}` and `Restrictions` uses `{kind: 'restrictions', flags, untilDate}`.
Both use `ChatRight` keys. Pass the member when available so local changes include its previous permissions.

## Networks without a feature

A provider implements every function of the features it declares and none of the others; registration refuses both gaps and extras. `featureContracts.js` says what the rest mean on such a network:

- Facts (`false`, `undefined`, `emptyList`): no entity has the trait, so the runtime answers `false`, `undefined` or a shared frozen empty list.
- Builders (`build`): they create provider input, so the runtime throws with the method and feature name.

A question whose true answer would be something else (an allowed permission, a size every photo needs) is core, or gets a positive wording. UI code hides entry points and screens with `backend.supports(feature)`; facts need no guard.

## Limits

`await backend.session.getLimits({premium})` answers every limit at once, for this account's tier unless `premium` says otherwise. The provider owns the defaults; a limit of a feature the network lacks is absent.

- Messages and files: `messageLength`, `captionLength`, `albumSize`, `fileSize` (bytes), `photoMimeTypes`.
- Chats and folders: `pinnedDialogs`, `pinnedDialogsInFolder`, `pinnedSavedDialogs`, `pinnedTopics`, `folders`, `chatsPerFolder`, `folderInviteLinks`, `joinedSharedFolders`, `joinedChannels`, `publicLinks`, `similarChannels`, `topicColors`.
- Profile and reactions: `bioLength`, `favoriteStickers`, `savedGifs`, `reactionsPerMessage`.
- Suggested posts: `suggestedPostRewardHours`, `suggestedPostStarsCommission` (a fraction).

## Entity fields

What the interface reads from an entity by meaning. A value is undefined and a list empty when the entity has none.

| Model function | Replaces | Answers |
| --- | --- | --- |
| `backend.model.peer.reportedParticipantsCount` | participants_count | the member count the server sent, or undefined |
| `backend.model.peer.onlineCount` | online_count | number |
| `backend.model.peer.adminsCount` | admins_count | number |
| `backend.model.peer.removedCount` | kicked_count | number |
| `backend.model.peer.joinRequests` | requests_pending, recent_requesters | {count, recentPeerIds} |
| `backend.model.peer.linkedMonoforumPeerId` | linked_monoforum_id | peer id |
| `backend.model.peer.linkedDiscussionPeerId` | linked_chat_id | peer id |
| `backend.model.peer.communityLinkedPeers` | linked_peers | list |
| `backend.model.peer.pendingLinkRequestsCount` | peer_link_requests_pending | number |
| `backend.model.peer.requestedByPeerId` | requested_by | peer id |
| `backend.model.peer.migratedToPeerId` | migrated_to | peer id |
| `backend.model.peer.defaultSendAsPeerId` | default_send_as | peer id |
| `backend.model.peer.pinnedMessageId` | pinned_msg_id | message id |
| `backend.model.peer.autoDeletePeriod` | ttl_period | seconds |
| `backend.model.peer.notifySettings` | notify_settings | settings for the notification functions |
| `backend.model.peer.restrictionReasons` | restriction_reason | list |
| `backend.model.peer.subscriptionUntil` | subscription_until_date | timestamp |
| `backend.model.peer.chargedMessageStars` | charge_paid_message_stars | number |
| `backend.model.peer.dataCenterId` | dc_id | number |
| `backend.model.peer.profilePhotos` | profile_photo, chat_photo, fallback_photo, personal_photo | {main, fallback, personal} |
| `backend.model.peer.commonChatsCount` | common_chats_count | number |
| `backend.model.peer.giftsCount` | stargifts_count | number |
| `backend.model.peer.disallowedGifts` | disallowed_gifts | settings |
| `backend.model.peer.starsRating` | stars_rating, stars_my_pending_rating | {level, stars, currentLevelStars, nextLevelStars, pending} |
| `backend.model.peer.personalChannel` | personal_channel_id | {peerId, messageId} |
| `backend.model.peer.mainProfileTab` | main_tab | tab for peer.profileTabKind |
| `backend.model.peer.savedMusic` | saved_music | document |
| `backend.model.peer.businessProfile` | business_\* | {workHours, location, intro, greetingMessage, awayMessage} |
| `backend.model.peer.connectedBot` | business_bot_id, business_bot_manage_url | {peerId, manageUrl} |
| `backend.model.peer.unknownSenderInfo` | phone_country, registration_month, name_change_date, photo_change_date | {phoneCountry, registrationMonth, nameChangedAt, photoChangedAt} |
| `backend.model.peer.contactSearchResults` | my_results, results | {myResults, results} |
| `backend.model.peer.privateForwardName` | private_forward_name | string |
| `backend.model.peer.chatReactions` | available_reactions | reactions for reaction.chatReactionsKind |
| `backend.model.peer.reactionsLimit` | reactions_limit | number |
| `backend.model.peer.slowModeSeconds` | slowmode_seconds | seconds |
| `backend.model.peer.appliedBoosts` | boosts_applied | number |
| `backend.model.peer.boostsToUnrestrict` | boosts_unrestrict | number |
| `backend.model.peer.guardBotPeerId` | guard_bot_id | peer id |
| `backend.model.peer.botActiveUsers` | bot_active_users | number |
| `backend.model.peer.inlinePlaceholder` | bot_inline_placeholder | string |
| `backend.model.peer.botInfos` | bot_info | list |
| `backend.model.peer.botProfile` | botInfo fields | {peerId, menuButton, privacyPolicyUrl, descriptionPhoto, descriptionDocument} |
| `backend.model.peer.botAppColors` | app_settings | {background, header} |
| `backend.model.peer.attachMenuBot` | bot_id, short_name, peer_types | {peerId, shortName, peerTypes} |
| `backend.model.peer.defaultBannedRights` | default_banned_rights | rights |
| `backend.model.peer.emojiStatus` | emoji_status | status for peer.emojiStatusKind |
| `backend.model.peer.verificationIconId` | bot_verification_icon | document id |
| `backend.model.peer.verificationDescription` | bot_verification | string |
| `backend.model.peer.profileColor` | profile_color | color for peer.colorDetails |
| `backend.model.peer.colorDetails` | color_id, accent_color, background_emoji_id, gift_emoji_id | {colorId, patternEmojiId, giftEmojiId, accentColor, darkAccentColor, colors, darkColors} |
| `backend.model.peer.chatThemeEmoji` | theme.emoticon, theme_emoticon | string |
| `backend.model.peer.primaryInviteLink` | exported_invite | link |
| `backend.model.peer.lastSeenAt` | status.was_online | timestamp |
| `backend.model.message.date` | date | Unix time in seconds |
| `backend.model.message.id` | mid | client message identifier |
| `backend.model.message.serviceAction` | action | service action, if present |
| `backend.model.message.attachment` | media | message media envelope, if present |
| `backend.model.message.text` | message | string |
| `backend.model.message.contentDetails` | message | `{mid, date, media, document, previewUrl, entities}` |
| `backend.model.message.actionDetails` | fields of messageAction\* | the action's facts by meaning, peers as peer ids |
| `backend.model.message.replyInfo` | reply_to\*, quote_\*, poll_option | {messageId, peerId, topId, monoforumPeerId, storyPeerId, storyId, quoteText, quoteEntities, quoteOffset, pollOption, forwardInfo, media} |
| `backend.model.message.forwardInfo` | fwd_from, saved_from_\*, channel_post | {fromPeerId, fromName, date, channelPostId, postAuthor, savedPeerId, savedMessageId, savedSenderPeerId, savedSenderName, savedDate} |
| `backend.model.message.editDate` | edit_date | timestamp |
| `backend.model.message.pendingId` | random_id | client-side pending send id |
| `backend.model.message.groupedId` | grouped_id | album id |
| `backend.model.message.postAuthor` | post_author | string |
| `backend.model.message.savedPeerId` | saved_peer_id | peer id |
| `backend.model.message.replyMarkup` | reply_markup | markup for the keyboard functions |
| `backend.model.message.suggestedPost` | suggested_post | {price, scheduleDate, accepted, rejected} |
| `backend.model.message.scheduleRepeatPeriod` | schedule_repeat_period | seconds |
| `backend.model.message.richDocument` | rich_message | rich document |
| `backend.model.message.restrictionReasons` | restriction_reason | list |
| `backend.model.message.autoDeletePeriod` | ttl_period | seconds |
| `backend.model.message.paidSearchLimit` | paid search quota error | {waitSeconds, starsAmount} or undefined |
| `backend.model.message.paidStars` | paid_message_stars | number |
| `backend.model.message.summaryLanguage` | summary_from_language | language code |
| `backend.model.message.viaBusinessBotPeerId` | via_business_bot_id | peer id |
| `backend.model.message.isViaGuestChat` | guestchat_via_from | boolean |
| `backend.model.message.guestChatViaPeerId` | guestchat_via_from | peer id |
| `backend.model.message.senderBoosts` | from_boosts_applied | number |
| `backend.model.message.repliesInfo` | replies | {recentPeerIds, readMaxId, maxId, discussionPeerId} |
| `backend.model.message.sponsoredDetails` | random_id, sponsor_info, additional_info, button_text | {id, sponsorInfo, additionalInfo, buttonText} |
| `backend.model.message.sponsoredInterval` | posts_between | number |
| `backend.model.message.effectDetails` | effect_sticker_id, effect_animation_id, static_icon_id | {stickerDocId, animationDocId, staticIconDocId} |
| `backend.model.media.mimeType` | mime_type | string |
| `backend.model.media.customEmojiId` | document_id | document id |
| `backend.model.media.documentName` | file_name | the name the app keeps on a document |
| `backend.model.media.contact` | phone_number, first_name, last_name, vcard, user_id | {phoneNumber, firstName, lastName, vcard, userPeerId} |
| `backend.model.media.todoCompletedByPeerId` | completed\_by | peer id |
| `backend.model.media.selfDestructSeconds` | ttl_seconds | seconds |
| `backend.model.media.extendedMedia` | extended_media | paid media |
| `backend.model.media.extendedDuration` | video_duration | seconds |
| `backend.model.media.receiptMessageId` | receipt_msg_id | message id |
| `backend.model.media.paidStars` | stars_amount | number |
| `backend.model.media.gameOutcome` | game_outcome | {tonAmount, stakeTonAmount} |
| `backend.model.media.invoiceAmount` | total_amount, currency | {amount, currency} |
| `backend.model.media.videoCover` | video_cover | photo |
| `backend.model.media.alternativeDocuments` | alt_documents | list |
| `backend.model.media.videoThumbs` | video_thumbs | list |
| `backend.model.media.videoSizes` | video_sizes | list |
| `backend.model.media.videoStartSeconds` | video_start_ts | seconds |
| `backend.model.media.strippedThumb` | stripped_thumb | bytes |
| `backend.model.media.locationAccuracy` | accuracy_radius | meters |
| `backend.model.media.webPageDetails` | site_name, display_url, cached_page, embed_\* | {siteName, displayUrl, instantView, embed} |
| `backend.model.media.giveawayDetails` | giveaway fields | {quantity, winnersCount, unclaimedCount, additionalPeersCount, untilDate, prizeDescription, countries, channelPeerId, launchMessageId} |
| `backend.model.media.hasAttachedPacks` | has_stickers, documentAttributeHasStickers | boolean |
| `backend.model.media.stickerSetDetails` | creator, masks, short_name, installed_date, thumb_document_id, thumb_version | {creator, masks, shortName, installedDate, thumbDocumentId, thumbVersion} |
| `backend.model.media.withStickerSetInstalled` | installed_date | a copy of the set |
| `backend.model.richDocument.mediaIds` | photo_id, video_id, audio_id, poster_photo_id, webpage_id | {photoId, videoId, audioId, posterPhotoId, webPageId} |
| `backend.model.richDocument.publishedAt` | published_date | timestamp |
| `backend.model.entity.replacedText` | old_text | string |
| `backend.model.dialog.topMessageId` | top_message | message id |
| `backend.model.dialog.unreadCount` | unread_count | number |
| `backend.model.dialog.unreadMentionsCount` | unread_mentions_count | number |
| `backend.model.dialog.unreadReactionsCount` | unread_reactions_count | number |
| `backend.model.dialog.unreadPollVotesCount` | unread_poll_votes_count | number |
| `backend.model.dialog.readInboxMaxId` | read_inbox_max_id | message id |
| `backend.model.dialog.readOutboxMaxId` | read_outbox_max_id | message id |
| `backend.model.dialog.folderId` | folder_id | number |
| `backend.model.dialog.notifySettings` | notify_settings | settings for the notification functions |
| `backend.model.dialog.autoDeletePeriod` | ttl_period | seconds |
| `backend.model.dialog.topicIcon` | icon_color, icon_emoji_id | {color, emojiId} |
| `backend.model.dialog.canManageTopic` | `topic.pFlags.my`, `peer.pFlags.bot_forum_view`, `peer.admin_rights` | `boolean` |
| `backend.model.dialog.folderPeers` | pinned_peers, include_peers, exclude_peers | {pinned, included, excluded} |
| `backend.model.dialog.withFolderPeers` | pinned_peers, include_peers, exclude_peers | a copy of the folder |
| `backend.model.reaction.peerId` | peer_id | peer id |
| `backend.model.reaction.recentReactions` | recent_reactions | list |
| `backend.model.reaction.topReactors` | top_reactors | list |
| `backend.model.reaction.isChosen` | chosen_order | boolean |
| `backend.model.reaction.assets` | center_icon, static_icon, \*_animation | {centerIcon, staticIcon, selectAnimation, aroundAnimation, appearAnimation} |
| `backend.model.participant.adminRights` | admin_rights | `AdminRights` |
| `backend.model.participant.bannedRights` | banned_rights | `Restrictions` |
| `backend.model.participant.removedByPeerId` | kicked_by | peer id |
| `backend.model.participant.subscriptionUntil` | subscription_until_date | timestamp |
| `backend.model.participant.adminLogChange` | prev_\*, new_\*, approved_by, join_muted | {previous, next, userPeerId, approvedByPeerId, joinMuted} |
| `backend.model.chatInvite.participantsCount` | participants_count | number |
| `backend.model.chatInvite.linkDetails` | admin_id, usage_limit, expire_date, subscription_pricing | {adminPeerId, usage, usageLimit, expiresAt, subscription} |
| `backend.model.chatInvite.subscriptionFormId` | subscription_form_id | id |
| `backend.model.call.participantsCount` | participants_count | number |
| `backend.model.call.isHandRaised` | raise_hand_rating | boolean |
| `backend.model.call.recordingStartedAt` | record_start_date | timestamp |
| `backend.model.call.scheduledAt` | schedule_date | timestamp |
| `backend.model.poll.closesAt` | close_date | timestamp |
| `backend.model.poll.allowedCountries` | countries_iso2 | list |
| `backend.model.poll.totalVoters` | total_voters | number |
| `backend.model.poll.recentVoterPeerIds` | recent_voters | list |
| `backend.model.poll.solution` | solution, solution_entities, solution_media | {text, entities, media} |
| `backend.model.poll.attachedMedia` | attached_media | media |
| `backend.model.gift.details` | fields of a star gift | {giftId, ownerPeerId, availability, upgradeStars, convertStars, value, offerMinStars, resellMinStars, lockedUntil, lastSaleDate, auctionSlug, craftChancePermille} |
| `backend.model.gift.savedDetails` | fields of a saved gift | {fromPeerId, messageId, collectionIds, upgradeStars, convertStars, transferStars, canExportAt, canTransferAt, prepaidUpgradeHash} |
| `backend.model.gift.collectionId` | collection_id | id |
| `backend.model.gift.backdropColors` | center_color, edge_color, pattern_color | {center, edge, pattern} |
| `backend.model.gift.giveawayStatus` | fields of giveaway info | {startDate, finishDate, joinedTooEarlyDate, disallowedChatId, disallowedCountry, giftCodeSlug, activatedCount} |
| `backend.model.story.stealthMode` | active_until_date, cooldown_until_date | {activeUntil, cooldownUntil} |
| `backend.model.story.albumId` | album_id | id |
| `backend.model.story.maxReadId` | max_read_id | story id |
| `backend.model.wallpaper.themeSettings` | base_theme, accent_color, outbox_accent_color, message_colors | {baseTheme, accentColor, outboxAccentColor, messageColors} |
| `backend.model.localSettings.defaults` | factory preferences | initial settings in the saved format |
| `backend.model.wallpaper.defaultTheme` | factory palettes | built-in theme |
| `backend.model.wallpaper.presetToThemeSettings` | accent preset and base theme | saved theme settings |
| `backend.model.wallpaper.blendWallpaperForTinted` | wallpaper and accent | wallpaper with a tinted palette |
| `backend.model.wallpaper.backgroundColors` | background_color, second_, third_, fourth_ | list of four |
| `backend.model.keyboard.buttonDetails` | button_id, copy_text, max_quantity, peer_type, peer_types | {buttonId, copyText, maxQuantity, peerType, peerTypes} |
| `backend.model.keyboard.requestPeerRules` | has_username, user_admin_rights, suggested_\* | {hasUsername, userAdminRights, suggestedName, suggestedUsername} |
| `backend.model.keyboard.preparedMessageDetails` | query_id, peer_types | {queryId, peerTypes} \| undefined |
| `backend.model.keyboard.inlineResultDetails` | send_message | {sendMessage} \| undefined |
| `backend.model.keyboard.inlineResultsDetails` | query_id, switch_pm, switch_webview | {queryId, switchPm, switchWebview} \| undefined |
| `backend.model.keyboard.inlineSwitchDetails` | start_param, text, url | {startParam, text, url} \| undefined |
| `backend.model.message.composeToneDetails` | author_id, emoji_id, installs_count, example_english | {authorPeerId, emojiId, installsCount, exampleEnglish} \| undefined |
| `backend.model.dialog.chatlistInviteDetails` | filter_id, already_peers, peers | {filterId, alreadyPeers, peers} \| undefined |
| `backend.model.media.fileLocationKey` | file location | stable download cache key |
| `backend.model.media.customEmojiIds` | emojiList.document_id | doc id list |
| `backend.model.auth.sessionDetails` | date_\*, device_model, system_version, app_\*, bot_id | {createdAt, activeAt, deviceModel, systemVersion, appName, appVersion, callRequestsDisabled, botPeerId} |
| `backend.model.auth.passkeyDetails` | software_emoji_id, last_usage_date | {emojiId, lastUsedAt} |
| `backend.model.auth.passwordDetails` | pending_reset_date, \*_email_pattern | {pendingResetAt, unconfirmedEmailPattern, loginEmailPattern} |
| `backend.model.auth.withPendingPasswordReset` | pending_reset_date | a copy of the password state |
| `backend.model.auth.sentCodeDetails` | next_type, email_pattern, reset_\* | {nextType, emailPattern, resetAvailablePeriod, resetPendingDate} |
| `backend.model.auth.countryDialCode` | country_code | string \| undefined |
| `backend.model.auth.countryLabel` | name, default_name | string |
| `backend.model.auth.countryDefaultName` | default_name | string \| undefined |
| `backend.model.auth.countryCodes` | country_codes | list of country codes |
| `backend.model.auth.needsCountriesRefresh` | countries.hash | boolean |
| `backend.model.auth.resetPasswordDetails` | until_date, retry_date | {untilDate, retryDate} |
| `backend.model.error.kind` | operation failure | BackendErrorKind |
| `backend.model.error.retryAfterSeconds` | throttled operation | delay in seconds, if provided |
| `backend.model.peer.photoId` | photo_id | photo id |
| `backend.model.peer.timezoneOffsetMinutes` | utc_offset | minutes |
| `backend.model.peer.businessScheduleDetails` | start_date, end_date | {startDate, endDate} |
| `backend.model.peer.channelLocationDetails` | geo_point, address | {address, point} |
| `backend.model.entity.mentionPeerId` | user_id | peer id |
| `backend.model.participant.bannedUntil` | until_date | timestamp |
| `backend.model.peer.primaryInvite` | exported_invite | invite object |
| `backend.model.chatInvite.importerPeerId` | user_id | peer id |
| `backend.model.gift.checkedCodeDetails` | from_id, to_id, used_date | {fromPeerId, toPeerId, usedAt} |
| `backend.model.call.messageSenderPeerId` | from_id | peer id |
| `backend.model.notification.notifySettings` | notify_settings | settings for the notification functions |
| `backend.model.notification.mutedUntil` | mute_until | timestamp |
| Push click | `backend.model.notification.pushTarget` | Message, peer stories or a reaction to an own story |
| Local notification | `backend.model.notification.pushPayload` | Service worker payload for the selected account |
| Story navigation | `backend.model.story.linkParams`, `backend.model.story.linkTarget` | All stories or a selected story |
| Public livestream | `backend.model.call.livestreamShareUrl` | Share link for the active username |
| Voice chat navigation | `backend.model.call.joinUrl`, `backend.model.call.linkTarget` | Join URL and destination peer and call |
| `backend.model.notification.details` | show_previews, stories_muted, stories_hide_sender, other_sound | {showPreviews, storiesMuted, storiesHideSender, otherSound} |
| `backend.model.notification.reactionDetails` | \*_notify_from, show_previews | {messagesFrom, storiesFrom, pollVotesFrom, showPreviews} |
| `backend.model.privacy.nonContactPaidStars` | noncontact_peers_paid_stars | number |
| `backend.model.privacy.autoDownloadLimits` | photo_size_max, video_size_max, file_size_max | {photoSize, videoSize, fileSize} |

## Semantics & `undefined` vs `false` notes

- Every predicate (`is*`, `has*`, `can*`, `are*`, `show*`, `display*`, `needs*`, `equals`) returns a strict `boolean` (`true` or `false`), even when the underlying Telegram `pFlags.<flag>` is `undefined` or the entity is `null`/`undefined`.
- Call sites that previously distinguished `pFlags.<flag> === undefined` vs `false` (for example, `isBannedParticipant` returning `undefined` when `pFlags.left` was absent, or `pFlags` spread into drafts/inputs) now receive `false`; when building TL inputs inside `model.input.*`, `false` is normalized back to `undefined` for optional `pFlags` fields.
- Value accessors return `undefined` when absent: `backend.model.peer.id`, `backend.model.peer.paidMessagesStars`, `backend.model.message.media`, `backend.model.message.threadId`, `backend.model.message.fwdFromName`, `backend.model.message.senderPeerId`, `backend.model.media.fileName`, `backend.model.media.duration`, `backend.model.media.dimensions`, `backend.model.participant.peerId`, `backend.model.participant.rank`.
- `backend.model.peer.activeUsernames` returns `[]` for null/undefined peers.

## TL -> Model Lookup Table

| TL constructor / flag / field | Model function | Neutral kind / return |
| --- | --- | --- |
| `user`, `chat`, `chatForbidden`, `channel`, `channelForbidden`, `community`, `communityForbidden`, `userEmpty`, `chatEmpty` | `backend.model.peer.kind` | `PeerKind` (`user` \| `group` \| `channel` \| `community` \| `empty`) |
| `peerUser`, `peerChat`, `peerChannel` | `backend.model.peer.refKind` | `PeerRefKind` |
| `userFull`, `chatFull`, `channelFull`, `communityFull` | `backend.model.peer.fullKind` | `PeerFullKind` |
| `userEmpty`, `chatEmpty`, `null`/`undefined` | `backend.model.peer.isEmpty` | `boolean` |
| `chatForbidden`, `channelForbidden`, `communityForbidden` | `backend.model.peer.isForbidden` | `boolean` |
| `user` | `backend.model.peer.isUser` | `boolean` |
| `chat`, `chatForbidden` | `backend.model.peer.isChat` | `boolean` |
| `channel`, `channelForbidden` | `backend.model.peer.isChannel` | `boolean` |
| `community`, `communityForbidden` | `backend.model.peer.isCommunity` | `boolean` |
| `peer.pFlags.megagroup` | `backend.model.peer.isMegagroup` | `boolean` |
| `peer.pFlags.broadcast` | `backend.model.peer.isBroadcast` | `boolean` |
| `channel` / `channelForbidden` && `!pFlags.megagroup` | `backend.model.peer.isBroadcastChannel` | `boolean` |
| `peer.pFlags.gigagroup` | `backend.model.peer.isBroadcastGroup` | `boolean` |
| `user` && `peer.pFlags.bot` | `backend.model.peer.isBot` | `boolean` |
| `peer.pFlags.forum` | `backend.model.peer.isForum` | `boolean` |
| `peer.pFlags.forum_tabs` | `backend.model.peer.isForumTabs` | `boolean` |
| `channel` && `peer.pFlags.monoforum` | `backend.model.peer.isMonoforum` | `boolean` |
| `peer.pFlags.monoforum_disabled` | `backend.model.peer.isMonoforumDisabled` | `boolean` |
| group or megagroup (non-broadcast, non-user, non-community) | `backend.model.peer.isAnyGroup` | `boolean` |
| `isAnyGroup` \|\| `peer.pFlags.signature_profiles` | `backend.model.peer.isLikeGroup` | `boolean` |
| `user.pFlags.self` | `backend.model.peer.isSelf` | `boolean` |
| `user` and not `bot`, `deleted`, or `support` | `backend.model.peer.isRegularUser` | `boolean` |
| `user.pFlags.contact` | `backend.model.peer.isContact` | `boolean` |
| `user.pFlags.mutual_contact` | `backend.model.peer.isMutualContact` | `boolean` |
| `user.pFlags.deleted` | `backend.model.peer.isDeleted` | `boolean` |
| `chat.pFlags.deactivated` | `backend.model.peer.isDeactivated` | `boolean` |
| `peer.pFlags.creator` | `backend.model.peer.isCreator` | `boolean` |
| `peer.pFlags.left` | `backend.model.peer.isLeft` | `boolean` |
| `peer.pFlags.kicked` | `backend.model.peer.isKicked` | `boolean` |
| `peer.pFlags.min` | `backend.model.peer.isMin` | `boolean` |
| `user.pFlags.premium` | `backend.model.peer.isPremium` | `boolean` |
| `peer.pFlags.verified` | `backend.model.peer.isVerified` | `boolean` |
| `peer.pFlags.scam` | `backend.model.peer.isScam` | `boolean` |
| `peer.pFlags.fake` | `backend.model.peer.isFake` | `boolean` |
| `user.pFlags.support` | `backend.model.peer.isSupport` | `boolean` |
| `peer.pFlags.restricted` / `restriction_reason` | `backend.model.peer.isRestricted` | `boolean` |
| `userFull.pFlags.blocked` | `backend.model.peer.isBlocked` | `boolean` |
| `chat.pFlags.call_active` | `backend.model.peer.hasCallActive` | `boolean` |
| `chat.pFlags.call_not_empty` | `backend.model.peer.hasCallNotEmpty` | `boolean` |
| `channel.pFlags.join_to_send` | `backend.model.peer.isJoinToSend` | `boolean` |
| `channel.pFlags.join_request` | `backend.model.peer.isJoinRequest` | `boolean` |
| `channel.pFlags.slowmode_enabled` | `backend.model.peer.isSlowmodeEnabled` | `boolean` |
| `channel.pFlags.signatures` | `backend.model.peer.hasSignatures` | `boolean` |
| `channel.pFlags.signature_profiles` | `backend.model.peer.hasSignatureProfiles` | `boolean` |
| `channel.pFlags.autotranslation` | `backend.model.peer.hasAutotranslation` | `boolean` |
| `peer.pFlags.noforwards`, `userFull.pFlags.noforwards_my_enabled`, `userFull.pFlags.noforwards_peer_enabled` | `backend.model.peer.hasNoForwards` | `boolean` |
| `peer.pFlags.contact_require_premium`, `userFull.pFlags.contact_require_premium` | `backend.model.peer.isPremiumRequired` | `boolean` |
| `user.pFlags.bot_attach_menu` | `backend.model.peer.isBotAttachMenu` | `boolean` |
| `user.pFlags.bot_can_edit` | `backend.model.peer.isBotCanEdit` | `boolean` |
| `user.pFlags.bot_can_manage_emoji_status` | `backend.model.peer.isBotCanManageEmojiStatus` | `boolean` |
| `user.pFlags.bot_forum_view` | `backend.model.peer.isBotForumView` | `boolean` |
| `user.pFlags.bot_forum_can_manage_topics` | `backend.model.peer.canManageBotforumTopics` | `boolean` |
| `user.pFlags.bot_guard` | `backend.model.peer.isBotGuard` | `boolean` |
| `user.pFlags.bot_guestchat` | `backend.model.peer.isBotGuestChat` | `boolean` |
| `user.pFlags.bot_has_main_app` | `backend.model.peer.isBotHasMainApp` | `boolean` |
| `user.pFlags.bot_nochats` | `backend.model.peer.isBotNoChats` | `boolean` |
| `community.pFlags.collapsed_in_dialogs` | `backend.model.peer.isCollapsedInDialogs` | `boolean` |
| `userFull.pFlags.phone_calls_available` | `backend.model.peer.hasPhoneCallsAvailable` | `boolean` |
| `userFull.pFlags.phone_calls_private` | `backend.model.peer.hasPhoneCallsPrivate` | `boolean` |
| `userFull.pFlags.video_calls_available` | `backend.model.peer.hasVideoCallsAvailable` | `boolean` |
| `userFull.pFlags.call_requests_disabled` | `backend.model.peer.isCallRequestsDisabled` | `boolean` |
| `userFull.pFlags.voice_messages_forbidden` | `backend.model.peer.isVoiceMessagesForbidden` | `boolean` |
| `fullPeer.pFlags.translations_disabled` | `backend.model.peer.isTranslationsDisabled` | `boolean` |
| `channelFull.pFlags.can_view_participants` | `backend.model.peer.canViewParticipants` | `boolean` |
| `channelFull.pFlags.can_view_stats` | `backend.model.peer.canViewStats` | `boolean` |
| `channelFull.pFlags.can_set_location` | `backend.model.peer.canSetLocation` | `boolean` |
| `channelFull.pFlags.can_set_stickers` | `backend.model.peer.canSetStickers` | `boolean` |
| `channelFull.pFlags.paid_media_allowed` | `backend.model.peer.isPaidMediaAllowed` | `boolean` |
| `channelFull.pFlags.paid_reactions_available` | `backend.model.peer.isPaidReactionsAvailable` | `boolean` |
| `channelFull.pFlags.hidden_prehistory` | `backend.model.peer.hasHiddenPrehistory` | `boolean` |
| `fullPeer.pFlags.stories_pinned_available` | `backend.model.peer.hasStoriesPinnedAvailable` | `boolean` |
| `userFull.pFlags.display_gifts_button` | `backend.model.peer.displayGiftsButton` | `boolean` |
| `user` \|\| `hasRights(peer, 'pin_messages')` | `backend.model.peer.canPinMessage` | `boolean` |
| `canSendToUser` / `hasRights` / `isPeerRestricted` | `backend.model.peer.canSend` | `boolean` |
| `channel.admin_rights.pFlags.manage_direct_messages` (with monoforum link) | `backend.model.peer.canManageDirectMessages` | `boolean` |
| `peer.admin_rights.pFlags.<right>` (`post_messages`, `manage_direct_messages`, `manage_linked_peers`, `manage_welcome_messages`, `anonymous`, …) | `backend.model.peer.hasAdminRight` | `boolean` |
| `peer.banned_rights.pFlags.<right>` (`send_messages`, `view_messages`, …) | `backend.model.peer.hasBannedRight` | `boolean` |
| `peer.default_banned_rights.pFlags.<right>` | `backend.model.peer.hasDefaultBannedRight` | `boolean` |
| `hasRights(peer, action, rights, isThread)` | `backend.model.peer.hasRights` | `boolean` |
| `fullPeer.send_paid_messages_stars` / `peer.send_paid_messages_stars` | `backend.model.peer.paidMessagesStars` | `number \| undefined` |
| `userStatusOnline`, `userStatusOffline`, `userStatusRecently`, `userStatusLastWeek`, `userStatusLastMonth` | `backend.model.peer.statusKind` | `PeerStatusKind` |
| `user.status` online/offline expiry or recency bucket (`0..3`) | `backend.model.peer.statusSortKey` | `number` |
| `emojiStatus`, `emojiStatusUntil`, `emojiStatusCollectible`, `emojiStatusEmpty` | `backend.model.peer.emojiStatusKind` | `EmojiStatusKind` |
| `emojiGroup`, `emojiGroupPremium`, `emojiGroupGreeting` | `backend.model.peer.emojiGroupKind` | `EmojiGroupKind` |
| `businessAwayMessageScheduleAlways`, `businessAwayMessageScheduleCustom`, `businessAwayMessageScheduleOutsideWorkHours` | `backend.model.peer.businessScheduleKind` | `BusinessScheduleKind` |
| `businessAwayMessage.pFlags.offline_only` | `backend.model.peer.isBusinessAwayOfflineOnly` | `boolean` |
| `peerSettings.pFlags.business_bot_can_reply` | `backend.model.peer.isBusinessBotCanReply` | `boolean` |
| `peerSettings.pFlags.business_bot_paused` | `backend.model.peer.isBusinessBotPaused` | `boolean` |
| `businessRecipients.pFlags.contacts` | `backend.model.peer.isBusinessRecipientsContacts` | `boolean` |
| `businessRecipients.pFlags.non_contacts` | `backend.model.peer.isBusinessRecipientsNonContacts` | `boolean` |
| `businessRecipients.pFlags.existing_chats` | `backend.model.peer.isBusinessRecipientsExistingChats` | `boolean` |
| `businessRecipients.pFlags.new_chats` | `backend.model.peer.isBusinessRecipientsNewChats` | `boolean` |
| `businessRecipients.pFlags.exclude_selected` | `backend.model.peer.isBusinessRecipientsExcludeSelected` | `boolean` |
| `username.pFlags.active` | `backend.model.peer.isUsernameActive` | `boolean` |
| `username.pFlags.editable` | `backend.model.peer.isUsernameEditable` | `boolean` |
| `sponsoredPeer` | `backend.model.peer.isSponsoredPeer` | `boolean` |
| `attachMenuBot.pFlags.inactive` | `backend.model.peer.isAttachMenuBotInactive` | `boolean` |
| `attachMenuBot.pFlags.show_in_attach_menu` | `backend.model.peer.showInAttachMenu` | `boolean` |
| `attachMenuBot.pFlags.show_in_side_menu` | `backend.model.peer.showInSideMenu` | `boolean` |
| `attachMenuBot.pFlags.has_settings` | `backend.model.peer.hasAttachMenuSettings` | `boolean` |
| `attachMenuBot.pFlags.side_menu_disclaimer_needed` | `backend.model.peer.needsSideMenuDisclaimer` | `boolean` |
| `boostsStatus.pFlags.my_boost` | `backend.model.peer.isBoostMine` | `boolean` |
| `boost.pFlags.unclaimed` | `backend.model.peer.isBoostUnclaimed` | `boolean` |
| `boostsStatus.prepaid_giveaways` | `backend.model.peer.prepaidGiveaways` | `PrepaidGiveaway[] \| undefined` |
| `getPeerId(peerRef)` | `backend.model.peer.peerId` | `PeerId` |
| `peer.id` | `backend.model.peer.id` | `number \| string \| undefined` |
| `getPeerActiveUsernames(peer)` | `backend.model.peer.activeUsernames` | `string[]` |
| `getPeerPhoto(peer)` | `backend.model.peer.hasPhoto` | `boolean` |
| not `chatPhotoEmpty` / `userProfilePhotoEmpty` | `backend.model.peer.isPhotoSet` | `boolean` |
| `userProfilePhoto.pFlags.personal` | `backend.model.peer.isPhotoPersonal` | `boolean` |
| `userProfilePhoto.pFlags.has_video` | `backend.model.peer.hasPhotoVideo` | `boolean` |
| `channelLocation` | `backend.model.peer.isChannelLocation` | `boolean` |
| `stats.broadcastStats`, `stats.megagroupStats`, `statsGraph`, `statsGraphAsync`, `statsGraphError`, `statsAbsValueAndPrev`, `statsPercentValue`, `statsGroupTopAdmin`, `statsGroupTopPoster`, `postInteractionCountersMessage`, `postInteractionCountersStory` | `backend.model.peer.statsKind` | `StatsKind` |
| `statsValue.pFlags.value_is_average` | `backend.model.peer.isStatsValueAverage` | `boolean` |
| `sendAsPeer.pFlags.premium_required` | `backend.model.peer.isSendAsPremiumRequired` | `boolean` |
| `Object.keys(rights.pFlags)` | `backend.model.peer.adminRightsKeys` | `string[]` |
| `canOpenBotAdminEditor(chat, missing)` | `backend.model.peer.canOpenBotAdminEditor` | `boolean` |
| `getBotAdminRightsForChat(options)` | `backend.model.peer.botAdminRightsForChat` | `AdminRights \| undefined` |
| `getBotExistingAdminRights(chat, participant)` | `backend.model.peer.botExistingAdminRights` | `AdminRights \| undefined` |
| `hasBotAdminRights(rights)` | `backend.model.peer.hasBotAdminRights` | `boolean` |
| `mergeBotAdminRights(rights, existing)` | `backend.model.peer.mergeBotAdminRights` | `AdminRights` |
| `userFull.pFlags.noforwards_peer_enabled` | `backend.model.peer.isNoForwardsPeerEnabled` | `boolean` |
| `canClearHistory(peer)` | `backend.model.peer.canClearHistory` | `boolean` |
| `canReportBot(peerId, peer)` | `backend.model.peer.canReportBot` | `boolean` |
| `getAddBotToChatAction(peer, fullPeer)` | `backend.model.peer.addBotToChatAction` | `object \| undefined` |
| `userFull.disallowed_gifts.pFlags` (all disallowed) | `backend.model.peer.areAllGiftsDisallowed` | `boolean` |
| `peer settings and PeerActionKind` | `backend.model.peer.supportsAction` | `boolean` |
| Replies, service, verification codes, hidden author and hidden replies peer ids | `backend.model.peer.specialKind` | `SpecialPeerKind \| undefined` |
| `t.me` subdomains that are not usernames | `backend.model.peer.isReservedLinkName` | `boolean` |
| `message`, `messageService`, `messageEmpty` | `backend.model.message.kind` | `MessageKind` |
| `messageEmpty` | `backend.model.message.isEmpty` | `boolean` |
| `messageService` | `backend.model.message.isService` | `boolean` |
| `message` | `backend.model.message.isRegular` | `boolean` |
| `messageAction*` (all 69 service action constructors) | `backend.model.message.actionKind` | `MessageActionKind` |
| `messageReplyHeader`, `messageReplyStoryHeader` | `backend.model.message.replyHeaderKind` | `ReplyHeaderKind` |
| `sendMessage*Action`, `sendMessageEmojiInteraction*` | `backend.model.message.typingActionKind` | `TypingActionKind` |
| `message.pFlags.is_outgoing` | `backend.model.message.isOutgoing` | `boolean` |
| `message.pFlags.out` | `backend.model.message.isOut` | `boolean` |
| `message.pFlags.is_scheduled` | `backend.model.message.isScheduled` | `boolean` |
| `message.pFlags.pinned` | `backend.model.message.isPinned` | `boolean` |
| `message.pFlags.post` | `backend.model.message.isPost` | `boolean` |
| Delete a message or cancel a queued send | `backend.model.message.canDelete` | `boolean` |
| Forward a message with peer restrictions applied | `backend.model.message.canForward` | `boolean` |
| `message.pFlags.unread` | `backend.model.message.isUnread` | `boolean` |
| `message.pFlags.media_unread` | `backend.model.message.isMediaUnread` | `boolean` |
| `message.pFlags.noforwards` | `backend.model.message.isNoForwards` | `boolean` |
| `message.pFlags.edit_hide` | `backend.model.message.isEditHide` | `boolean` |
| `message.pFlags.invert_media` | `backend.model.message.isInvertMedia` | `boolean` |
| `message.pFlags.sponsored` | `backend.model.message.isSponsored` | `boolean` |
| `sponsoredMessage.pFlags.recommended` | `backend.model.message.isSponsoredRecommended` | `boolean` |
| `sponsoredMessage.pFlags.show_peer_photo` | `backend.model.message.showSponsoredPeerPhoto` | `boolean` |
| `messages.sponsoredMessages` | `backend.model.message.hasSponsoredMessages` | `boolean` |
| not `searchPostsFlood.pFlags.query_is_free` | `backend.model.message.isSearchQueryPaid` | `boolean` |
| `aiComposeTone` | `backend.model.message.isComposeTone` | `boolean` |
| `aiComposeTone.pFlags.creator` | `backend.model.message.isComposeToneCreator` | `boolean` |
| `getServerMessageId(mid)` | `backend.model.message.serverId` | `number` |
| `isEphemeralMessageId(mid)` | `backend.model.message.isEphemeralId` | `boolean` |
| `inputReplyToEphemeralMessage` | `backend.model.message.isEphemeralReplyTarget` | `boolean` |
| `message.pFlags.local` (client-only placeholder / sponsored / bot bio) | `backend.model.message.isClientOnly` | `boolean` |
| `isLocalMessage` (`is_outgoing \|\| currentlyTyping`, not yet on server) | `backend.model.message.isPending` | `boolean` |
| `message.pFlags.ephemeral` / `isEphemeralMessage` | `backend.model.message.isEphemeral` | `boolean` |
| `isOwnMessage(message)` | `backend.model.message.isOwn` | `boolean` |
| `isMessageRestricted(message)` | `backend.model.message.isRestricted` | `boolean` |
| `isMessageSensitive(message)` | `backend.model.message.isSensitive` | `boolean` |
| `inputMessagesFilterEmpty` / absent | `backend.model.message.isEmptySearchFilter` | `boolean` |
| `getMainGroupedMessage(messages)` | `backend.model.message.mainGrouped` | `object \| undefined` |
| `getGroupedText(messages)` | `backend.model.message.groupedText` | `object \| undefined` |
| `getUniqueCustomEmojisFromMessage(message)` | `backend.model.message.uniqueCustomEmojis` | `DocId[]` |
| `message` stub for cross-peer reply media | `backend.model.message.createReplyMediaStub` | TL `Message.message` |
| `clearMessageId(id, toServer)` | `backend.model.message.clearId` | `number \| undefined` |
| `isTempId(id)` | `backend.model.message.isTempId` | `boolean` |
| External message reference | `backend.model.message.linkTargetId` | Message ID in the destination conversation |
| `getHistoryStorageKey(options)` | `backend.model.message.historyStorageKey` | `string` |
| `getHistoryStorageType(options)` | `backend.model.message.historyStorageType` | `string` |
| `message.pFlags.is_single` | `backend.model.message.isSingle` | `boolean` |
| `message.pFlags.currentlyTyping` | `backend.model.message.isCurrentlyTyping` | `boolean` |
| `message.pFlags.fakeForSavedMusic` | `backend.model.message.isFakeForSavedMusic` | `boolean` |
| `message.pFlags.reactions_are_possible` | `backend.model.message.areReactionsPossible` | `boolean` |
| `message.pFlags.can_report` | `backend.model.message.canReport` | `boolean` |
| `message.replies.pFlags.comments` | `backend.model.message.hasComments` | `boolean` |
| `replyTo.pFlags.forum_topic` | `backend.model.message.isForumTopicReply` | `boolean` |
| `replyTo.pFlags.quote` | `backend.model.message.isQuoteReply` | `boolean` |
| `message.fwd_from.pFlags.saved_out` | `backend.model.message.isSavedOutForward` | `boolean` |
| `message.suggested_post.pFlags.accepted` | `backend.model.message.isSuggestedPostAccepted` | `boolean` |
| `message.suggested_post.pFlags.rejected` | `backend.model.message.isSuggestedPostRejected` | `boolean` |
| `action.pFlags.accepted` | `backend.model.message.isActionAccepted` | `boolean` |
| `action.pFlags.declined` | `backend.model.message.isActionDeclined` | `boolean` |
| `action.pFlags.rejected` | `backend.model.message.isActionRejected` | `boolean` |
| `action.pFlags.expired` | `backend.model.message.isActionExpired` | `boolean` |
| `messageActionConferenceCall.pFlags.active` | `backend.model.message.isActiveConference` | `boolean` |
| `action.pFlags.missed` | `backend.model.message.isActionMissed` | `boolean` |
| `action.pFlags.video` | `backend.model.message.isActionVideo` | `boolean` |
| `action.pFlags.attach_menu` | `backend.model.message.isActionAttachMenu` | `boolean` |
| `action.pFlags.from_request` | `backend.model.message.isActionFromRequest` | `boolean` |
| `action.pFlags.from_offer` | `backend.model.message.isActionFromOffer` | `boolean` |
| `action.pFlags.for_both` | `backend.model.message.isActionForBoth` | `boolean` |
| `action.pFlags.same` | `backend.model.message.isActionSame` | `boolean` |
| `action.pFlags.stars` | `backend.model.message.isActionStars` | `boolean` |
| `action.pFlags.upgrade` | `backend.model.message.isActionUpgrade` | `boolean` |
| `action.pFlags.upgraded` | `backend.model.message.isActionUpgraded` | `boolean` |
| `action.pFlags.upgrade_separate` | `backend.model.message.isActionUpgradeSeparate` | `boolean` |
| `action.pFlags.prepaid_upgrade` | `backend.model.message.isActionPrepaidUpgrade` | `boolean` |
| `action.pFlags.via_giveaway` | `backend.model.message.isActionViaGiveaway` | `boolean` |
| `action.pFlags.recurring_init` | `backend.model.message.isActionRecurringInit` | `boolean` |
| `action.pFlags.recurring_used` | `backend.model.message.isActionRecurringUsed` | `boolean` |
| `action.pFlags.unclaimed` | `backend.model.message.isActionUnclaimed` | `boolean` |
| `action.pFlags.balance_too_low` | `backend.model.message.isActionBalanceTooLow` | `boolean` |
| `reportResultReported`, `reportResultAddComment`, `reportResultChooseOption`, `channels.sponsoredMessageReportResultReported`, `channels.sponsoredMessageReportResultAdsHidden` | `backend.model.message.reportResultKind` | `ReportResultKind` |
| `reportResult.pFlags.optional` | `backend.model.message.isReportOptionOptional` | `boolean` |
| `urlAuthResultAccepted`, `urlAuthResultRequest`, `urlAuthResultDefault` | `backend.model.message.urlAuthResultKind` | `UrlAuthResultKind` |
| `urlAuthResult.match_codes`, `urlAuthResult.pFlags.match_codes_first` | `backend.model.message.loginMatch` | `{codes, first} or undefined` |
| `urlAuthResult.pFlags.request_write_access` | `backend.model.message.isUrlAuthRequestWriteAccess` | `boolean` |
| `getMediaFromMessage(message, onlyInner, index)` | `backend.model.message.media` | `object \| undefined` |
| `getMessageThreadId(message, isForum)` | `backend.model.message.threadId` | `number \| undefined` |
| `getFwdFromName(fwd)` | `backend.model.message.fwdFromName` | `string \| undefined` |
| `message.fromId` / `message.from_id` / `message.peerId` | `backend.model.message.senderPeerId` | `PeerId \| undefined` |
| `getUnreadReactions(message)` | `backend.model.message.unreadReactions` | `object[] \| undefined` |
| `isMentionUnread(message)` | `backend.model.message.isMentionUnread` | `boolean` |
| `getMediaDurationFromMessage(message)` | `backend.model.message.mediaDuration` | `number \| undefined` |
| `isMessageOutAlwaysRead(peer, message, myId)` | `backend.model.message.isOutAlwaysRead` | `boolean` |
| synthetic local `message` / `messageService` (sponsored, bot description, placeholder) | `backend.model.message.buildLocal` | TL `Message` / `MessageService` |
| `isForwardOfForward(message)` | `backend.model.message.isForwardOfForward` | `boolean` |
| `message.fwd_from` | `backend.model.message.isForwarded` | `boolean` |
| `message.from_id._ === 'peerChannel' && message.fromId === message.fwdFromId` | `backend.model.message.isForwardFromSenderChannel` | `boolean` |
| `isUnreadByReadCursor(readMaxId, mid)` | `backend.model.message.isUnreadByReadCursor` | `boolean` |
| `canSeeMessageMedia(message)` | `backend.model.message.canSeeMedia` | `boolean` |
| `{_: 'messageMediaCall', action}` | `backend.model.message.buildCallMedia` | TL `MessageMedia.messageMediaCall` |
| `{_: 'messageMediaDocument', document, pFlags: {}}` | `backend.model.message.buildDocumentMedia` | TL `MessageMedia.messageMediaDocument` |
| synthetic webpage preview `message` with `messageEntityUrl` | `backend.model.message.buildWebPagePreview` | TL `Message` |
| `messageMedia*` (all 21 media constructors) | `backend.model.media.kind` | `MediaKind` |
| `messageMediaEmpty` | `backend.model.media.isEmpty` | `boolean` |
| `messageMediaUnsupported` | `backend.model.media.isUnsupported` | `boolean` |
| `document` + `documentAttribute*` (`Sticker`, `Animated`, `Video`, `Audio`, `CustomEmoji`) | `backend.model.media.documentKind` | `DocumentKind` |
| `webPage`, `webPageEmpty`, `webPagePending`, `webPageNotModified` | `backend.model.media.webPageKind` | `WebPageKind` |
| `webPageAttributeStickerSet`, `webPageAttributeStory`, `webPageAttributeStarGiftCollection`, `webPageAttributeUniqueStarGift` | `backend.model.media.webPageAttributeKind` | `WebPageAttributeKind` |
| `photoSize`, `photoSizeProgressive`, `photoStrippedSize`, `photoPathSize`, `videoSize`, `photoSizeEmpty` | `backend.model.media.photoSizeKind` | `PhotoSizeKind` |
| `inputDocumentFileLocation`, `inputPhotoFileLocation`, `inputPeerPhotoFileLocation`, `inputStickerSetThumb`, `inputWebFileLocation`, `inputWebFileGeoPointLocation`, `inputFileLocation` | `backend.model.media.fileLocationKind` | `FileLocationKind` |
| `messageExtendedMediaPreview`, `messageExtendedMedia` | `backend.model.media.extendedMediaKind` | `ExtendedMediaKind` |
| `media.pFlags.spoiler` | `backend.model.media.isSpoiler` | `boolean` |
| `media.pFlags.safe` | `backend.model.media.isSafe` | `boolean` |
| `media.pFlags.voice`, `documentAttributeAudio.pFlags.voice` | `backend.model.media.isVoice` | `boolean` |
| `media.pFlags.round`, `documentAttributeVideo.pFlags.round_message` | `backend.model.media.isRound` | `boolean` |
| `documentAttributeAnimated` | `backend.model.media.isAnimated` | `boolean` |
| `documentAttributeSticker` | `backend.model.media.isSticker` | `boolean` |
| `documentAttributeVideo` | `backend.model.media.isVideo` | `boolean` |
| `documentAttributeAudio` | `backend.model.media.isAudio` | `boolean` |
| `documentAttributeCustomEmoji` | `backend.model.media.isCustomEmoji` | `boolean` |
| `media.pFlags.via_mention` | `backend.model.media.isViaMention` | `boolean` |
| `media.pFlags.force_large_media` | `backend.model.media.isForceLargeMedia` | `boolean` |
| `media.pFlags.force_small_media` | `backend.model.media.isForceSmallMedia` | `boolean` |
| `webPage.pFlags.has_large_media` | `backend.model.media.hasLargeMedia` | `boolean` |
| `media.pFlags.video` / `pFlags.has_video` | `backend.model.media.hasVideo` | `boolean` |
| not `geoPointEmpty` | `backend.model.media.hasGeoPoint` | `boolean` |
| `stickerSet.pFlags.emojis` / `webPageAttributeStickerSet.pFlags.emojis` | `backend.model.media.isStickerSetEmojis` | `boolean` |
| `documentAttributeCustomEmoji.pFlags.text_color` | `backend.model.media.isStickerTextColor` | `boolean` |
| `messageMedia.pFlags.nopremium` | `backend.model.media.isNoPremium` | `boolean` |
| `inputStickerSet*` cache key (`id \| short_name \| emoticon \| _`) | `backend.model.media.stickerSetRefKey` | `string \| undefined` |
| `generatePhotoForExtendedMediaPreview(extendedMedia)` | `backend.model.media.extendedPreviewPhoto` | TL `Photo` |
| placeholder `photo` with `photoSize` `(w, h)` | `backend.model.media.createPlaceholderPhoto` | TL `Photo` |
| `document.pFlags.stickerThumbConverted` | `backend.model.media.isStickerThumbConverted` | `boolean` |
| `todoList.pFlags.others_can_append` | `backend.model.media.isTodoOthersCanAppend` | `boolean` |
| `todoList.pFlags.others_can_complete` | `backend.model.media.isTodoOthersCanComplete` | `boolean` |
| `giveaway.pFlags.only_new_subscribers` | `backend.model.media.isGiveawayOnlyNewSubscribers` | `boolean` |
| `giveawayInfo.pFlags.participating` | `backend.model.media.isGiveawayParticipating` | `boolean` |
| `giveawayInfo.pFlags.refunded` | `backend.model.media.isGiveawayRefunded` | `boolean` |
| `giveawayInfo.pFlags.winner` | `backend.model.media.isGiveawayWinner` | `boolean` |
| `photo` | `backend.model.media.isPhoto` | `boolean` |
| `document` | `backend.model.media.isDocument` | `boolean` |
| `game` | `backend.model.media.isGame` | `boolean` |
| `webPage` | `backend.model.media.isWebPage` | `boolean` |
| `getMediaPreviewLabel(media, options)` | `backend.model.media.previewLabel` | `string` |
| `documentAttributeFilename.file_name` | `backend.model.media.fileName` | `string \| undefined` |
| `document.duration` / `documentAttribute{Video,Audio}.duration` | `backend.model.media.duration` | `number \| undefined` |
| `document.{w,h}` / attribute `{w,h}` | `backend.model.media.dimensions` | `{w, h} \| undefined` |
| `canVideoBeAnimated(options)` | `backend.model.media.canVideoBeAnimated` | `boolean` |
| synthetic stripped `photo` for spoiler preview | `backend.model.media.createStrippedPhoto` | TL `Photo` |
| synthetic outgoing `message` + `document` for attachment preview | `backend.model.media.createPreviewDocumentMessage` | TL `Message` |
| `inputStickerSetID` | `backend.model.media.isStickerSetIdRef` | `boolean` |
| `inputMediaWebPage` | `backend.model.media.isInputWebPage` | `boolean` |
| `getAttachMenuBotIcon(bot)` | `backend.model.media.attachMenuBotIcon` | `object \| undefined` |
| `makeMessageMediaInputForSuggestedPost(media)` | `backend.model.media.makeMessageMediaInputForSuggestedPost` | `object \| undefined` |
| `documentAttributeAudio` | `backend.model.media.audioAttribute` | `object \| undefined` |
| `getPhotoDownloadOptions(photo, size, ...)` | `backend.model.media.photoDownloadOptions` | `object` |
| `getDocumentDownloadOptions(doc, thumb, ...)` | `backend.model.media.documentDownloadOptions` | `object` |
| `dialog`, `forumTopic`, `forumTopicDeleted`, `savedDialog`, `monoForumDialog` | `backend.model.dialog.kind` | `DialogKind` |
| `dialogFilter`, `dialogFilterChatlist`, `dialogFilterDefault` | `backend.model.dialog.folderKind` | `FolderKind` |
| `dialog` | `backend.model.dialog.isDialog` | `boolean` |
| `dialog.unread_count`, `dialog.pFlags.unread_mark` | `backend.model.dialog.isUnread` | `boolean` |
| `forumTopic` | `backend.model.dialog.isForumTopic` | `boolean` |
| `forumTopicDeleted` | `backend.model.dialog.isForumTopicDeleted` | `boolean` |
| `savedDialog` | `backend.model.dialog.isSavedDialog` | `boolean` |
| `monoForumDialog` | `backend.model.dialog.isMonoforumDialog` | `boolean` |
| `folder.pinnedPeerIds` | `backend.model.dialog.isPinnedInFolder` | `boolean` |
| `dialog.pFlags.pinned` | `backend.model.dialog.isPinned` | `boolean` |
| `dialog.pFlags.unread_mark` | `backend.model.dialog.isUnreadMark` | `boolean` |
| `dialog.pFlags.hidden`, `topic.pFlags.hidden` | `backend.model.dialog.isHidden` | `boolean` |
| `dialog.pFlags.view_forum_as_messages` | `backend.model.dialog.isViewForumAsMessages` | `boolean` |
| `dialog.pFlags.nopaid_messages_exception` | `backend.model.dialog.hasNoPaidMessagesException` | `boolean` |
| `draftMessage` | `backend.model.dialog.isDraft` | `boolean` |
| `draftMessage.pFlags.no_webpage` | `backend.model.dialog.isDraftNoWebpage` | `boolean` |
| `draftsAreEqual(draft1, draft2)` | `backend.model.dialog.draftsAreEqual` | `boolean` |
| `getDialogKey(dialog)` | `backend.model.dialog.key` | `PeerId \| number \| undefined` |
| `dialogFilter.pFlags.title_noanimate` | `backend.model.dialog.isFolderTitleNoAnimate` | `boolean` |
| `dialogFilterChatlist.pFlags.has_my_invites` | `backend.model.dialog.hasFolderMyInvites` | `boolean` |
| `chatlistUpdates` | `backend.model.dialog.isChatlistUpdates` | `boolean` |
| `chatlists.chatlistInviteAlready` | `backend.model.dialog.isChatlistInviteAlready` | `boolean` |
| `getDialogIndex(dialog, indexKey)` | `backend.model.dialog.getIndex` | `number \| undefined` |
| `getDialogIndexKey(filterId)` | `backend.model.dialog.getIndexKey` | `string` |
| `createHistoryStorage(key)` | `backend.model.message.createHistoryStorage` | `HistoryStorage` |
| `messageEntity*` (all 32 entity constructors + `inputMessageEntityMentionName`) | `backend.model.entity.kind` | `EntityKind` |
| `messageEntityFormattedDate.pFlags.relative` | `backend.model.entity.isRelativeDate` | `boolean` |
| `messageEntityFormattedDate.pFlags.short_date` | `backend.model.entity.isShortDate` | `boolean` |
| `messageEntityFormattedDate.pFlags.long_date` | `backend.model.entity.isLongDate` | `boolean` |
| `messageEntityFormattedDate.pFlags.short_time` | `backend.model.entity.isShortTime` | `boolean` |
| `messageEntityFormattedDate.pFlags.long_time` | `backend.model.entity.isLongTime` | `boolean` |
| `messageEntityFormattedDate.pFlags.day_of_week` | `backend.model.entity.isDayOfWeek` | `boolean` |
| `messageEntityBlockquote.pFlags.collapsed` | `backend.model.entity.isCollapsed` | `boolean` |
| expand `messageEntityBlockquote` entities | `backend.model.entity.expandBlockquotes` | `MessageEntity[]` |
| `Object.keys(entity.pFlags).length > 0` (formatted date) | `backend.model.entity.hasDateFormat` | `boolean` |
| `entity.pFlags` (formatted date options) | `backend.model.entity.dateFormatFlags` | `object` |
| `deepEqual(entity1.pFlags, entity2.pFlags)` (formatted date) | `backend.model.entity.sameDateFormat` | `boolean` |
| `passEntities[kind] \|\| passEntities[entity._]` | `backend.model.entity.isInPassMap` | `boolean` |
| `{_: 'messageEntity*', ...}` construction | `backend.model.entity.create` | TL `MessageEntity` |
| `{_: 'textWithEntities', text, entities}` construction | `backend.model.entity.createTextWithEntities` | TL `TextWithEntities` |
| `pageBlock*` (all 38 block constructors) | `backend.model.richDocument.blockKind` | `RichBlockKind` |
| `block._` (diagnostic label for unknown blocks) | `backend.model.richDocument.blockTypeName` | `string` |
| `text*` (all 30 rich text constructors) | `backend.model.richDocument.textKind` | `RichTextKind` |
| `pageListItemText`, `pageListItemBlocks`, `pageListOrderedItemText`, `pageListOrderedItemBlocks` | `backend.model.richDocument.listItemKind` | `RichListItemKind` |
| `page.pFlags.rtl` | `backend.model.richDocument.isRtl` | `boolean` |
| `richMessage.pFlags.part` / `page.pFlags.part` | `backend.model.richDocument.isPart` | `boolean` |
| `block.pFlags.full_width` | `backend.model.richDocument.isFullWidth` | `boolean` |
| `block.pFlags.allow_scrolling` | `backend.model.richDocument.isAllowScrolling` | `boolean` |
| `block.pFlags.bordered` | `backend.model.richDocument.isBordered` | `boolean` |
| `block.pFlags.striped` | `backend.model.richDocument.isStriped` | `boolean` |
| `block.pFlags.open` | `backend.model.richDocument.isOpen` | `boolean` |
| `block.pFlags.reversed` | `backend.model.richDocument.isReversed` | `boolean` |
| `cell.pFlags.header` | `backend.model.richDocument.isCellHeader` | `boolean` |
| `cell.pFlags.align_center` | `backend.model.richDocument.isCellAlignCenter` | `boolean` |
| `cell.pFlags.align_right` | `backend.model.richDocument.isCellAlignRight` | `boolean` |
| `cell.pFlags.valign_middle` | `backend.model.richDocument.isCellValignMiddle` | `boolean` |
| `cell.pFlags.valign_bottom` | `backend.model.richDocument.isCellValignBottom` | `boolean` |
| `listItem.pFlags.checkbox` | `backend.model.richDocument.isListItemCheckbox` | `boolean` |
| `listItem.pFlags.checked` | `backend.model.richDocument.isListItemChecked` | `boolean` |
| `textDate.pFlags` | `backend.model.richDocument.dateFormatFlags` | `object \| undefined` |
| `{_: 'text*', ...}` construction | `backend.model.richDocument.createText` | TL `RichText` |
| `{_: 'pageBlock*', ...}` construction | `backend.model.richDocument.createBlock` | TL `PageBlock` |
| `{_: 'pageList*', ...}` construction | `backend.model.richDocument.createListItem` | TL `PageListItem` |
| `{_: 'pageTableRow', cells}` construction | `backend.model.richDocument.createTableRow` | TL `PageTableRow` |
| `{_: 'pageTableCell', ...}` construction | `backend.model.richDocument.createTableCell` | TL `PageTableCell` |
| `{_: 'page', ...}` construction | `backend.model.richDocument.createPage` | TL `Page` |
| synthetic audio `message` for `pageBlockAudio` | `backend.model.richDocument.createAudioMessage` | TL `Message` |
| `reactionEmoji`, `reactionCustomEmoji`, `reactionPaid`, `reactionEmpty` | `backend.model.reaction.kind` | `ReactionKind` |
| `chatReactionsAll`, `chatReactionsSome`, `chatReactionsNone` | `backend.model.reaction.chatReactionsKind` | `ChatReactionsKind` |
| `paidReactionPrivacyDefault`, `paidReactionPrivacyAnonymous`, `paidReactionPrivacyPeer` | `backend.model.reaction.paidPrivacyKind` | `PaidReactionPrivacyKind` |
| not `reactionEmpty` | `backend.model.reaction.isSet` | `boolean` |
| `reactionEmoji` | `backend.model.reaction.isEmoji` | `boolean` |
| `reactionCustomEmoji` | `backend.model.reaction.isCustomEmoji` | `boolean` |
| `reactionPaid` | `backend.model.reaction.isPaid` | `boolean` |
| `availableReaction` | `backend.model.reaction.isAvailableReaction` | `boolean` |
| `availableReaction.pFlags.inactive` | `backend.model.reaction.isInactive` | `boolean` |
| `chatReactionsAll.pFlags.allow_custom` | `backend.model.reaction.isAllowCustom` | `boolean` |
| `messageReactions.pFlags.can_see_list` | `backend.model.reaction.canSeeList` | `boolean` |
| `messageReactions.pFlags.reactions_as_tags` | `backend.model.reaction.areReactionsAsTags` | `boolean` |
| `messagePeerReaction.pFlags.my` | `backend.model.reaction.isMy` | `boolean` |
| `messagePeerReaction.pFlags.unread` | `backend.model.reaction.isUnread` | `boolean` |
| `messageReactor.pFlags.anonymous` | `backend.model.reaction.isAnonymous` | `boolean` |
| `reactionsEqual(a, b)` | `backend.model.reaction.equals` | `boolean` |
| `availableEffect.pFlags.premium_required` | `backend.model.reaction.isEffectPremiumRequired` | `boolean` |
| `chatParticipant*`, `channelParticipant*` | `backend.model.participant.role` | `ParticipantRole` |
| `chatParticipantCreator`, `channelParticipantCreator` | `backend.model.participant.isCreator` | `boolean` |
| `chatParticipantAdmin`, `channelParticipantAdmin`, creator | `backend.model.participant.isAdmin` | `boolean` |
| `channelParticipantBanned` && `pFlags.left` | `backend.model.participant.isBanned` | `boolean` |
| `channelParticipantLeft` / `pFlags.left` | `backend.model.participant.isLeft` | `boolean` |
| `channelParticipantSelf` / `pFlags.self` | `backend.model.participant.isSelf` | `boolean` |
| `participant.pFlags.can_edit` | `backend.model.participant.canEdit` | `boolean` |
| `chatParticipantsForbidden` | `backend.model.participant.isParticipantsForbidden` | `boolean` |
| `participant.banned_rights.pFlags.view_messages` | `backend.model.participant.isViewMessagesBanned` | `boolean` |
| `getParticipantPeerId(participant)` | `backend.model.participant.peerId` | `PeerId \| undefined` |
| `getParticipantRank(participant)` | `backend.model.participant.rank` | `string \| undefined` |
| `channelAdminLogEventAction*` (all 19 action constructors) | `backend.model.participant.adminLogActionKind` | `AdminLogActionKind` |
| `channelAdminLogEvent` | `backend.model.participant.isAdminLogEvent` | `boolean` |
| `removeChatBannedRightsFromParticipant(channel, rights)` | `backend.model.participant.removeChatBannedRights` | `Restrictions` |
| `rights.pFlags` | `backend.model.participant.rightsFlags` | `Record<string, boolean> \| undefined` |
| synthetic `channelParticipant` / `chatParticipant` | `backend.model.participant.createMissing` | `Participant` |
| `privacyValue*` (all 10 rule constructors) | `backend.model.privacy.ruleKind` | `PrivacyRuleKind` |
| `requirementToContactEmpty`, `requirementToContactPremium`, `requirementToContactPaidMessages` | `backend.model.privacy.contactRequirementKind` | `ContactRequirementKind` |
| `globalPrivacySettings.pFlags.archive_and_mute_new_noncontact_peers` | `backend.model.privacy.isArchiveAndMuteNonContacts` | `boolean` |
| `globalPrivacySettings.pFlags.keep_archived_unmuted` | `backend.model.privacy.isKeepArchivedUnmuted` | `boolean` |
| `globalPrivacySettings.pFlags.keep_archived_folders` | `backend.model.privacy.isKeepArchivedFolders` | `boolean` |
| `globalPrivacySettings.pFlags.hide_read_marks` | `backend.model.privacy.isHideReadMarks` | `boolean` |
| `globalPrivacySettings.pFlags.new_noncontact_peers_require_premium` | `backend.model.privacy.isNewNonContactsRequirePremium` | `boolean` |
| `globalPrivacySettings.pFlags.display_gifts_button` | `backend.model.privacy.isDisplayGiftsButton` | `boolean` |
| `contentSettings.pFlags.sensitive_enabled` | `backend.model.privacy.isSensitiveEnabled` | `boolean` |
| `contentSettings.pFlags.sensitive_can_change` | `backend.model.privacy.canChangeSensitive` | `boolean` |
| `autoDownloadSettings.pFlags.disabled` | `backend.model.privacy.isAutoDownloadDisabled` | `boolean` |
| `missingInvitee.pFlags.premium_required_for_pm` | `backend.model.privacy.isPremiumRequiredForPm` | `boolean` |
| `missingInvitee.pFlags.premium_would_allow_invite` | `backend.model.privacy.isPremiumWouldAllowInvite` | `boolean` |
| `globalPrivacySettings` -> neutral draft | `backend.model.privacy.toGlobalPrivacyDraft` | neutral draft object |
| `storyItem`, `storyItemDeleted`, `storyItemSkipped` | `backend.model.story.kind` | `StoryKind` |
| `storyItem` | `backend.model.story.isItem` | `boolean` |
| `storyItemDeleted` | `backend.model.story.isDeleted` | `boolean` |
| `storyItemSkipped` | `backend.model.story.isSkipped` | `boolean` |
| `storyItem.pFlags.pinned` | `backend.model.story.isPinned` | `boolean` |
| `storyItem.pFlags.noforwards` | `backend.model.story.isNoForwards` | `boolean` |
| `storyItem.media.call` | `backend.model.story.liveStream` | `InputGroupCall?` |
| `storyItem.media_areas` | `backend.model.story.place` | `{title, reference}?` |
| `storyItem.sent_reaction` | `backend.model.story.hasReaction` | `boolean` |
| `storyItem.pFlags.out` | `backend.model.story.isOut` | `boolean` |
| `storyItem.pFlags.public` | `backend.model.story.isPublic` | `boolean` |
| `storyItem.pFlags.close_friends` | `backend.model.story.isCloseFriends` | `boolean` |
| `storyItem.pFlags.contacts` | `backend.model.story.isContacts` | `boolean` |
| `storyItem.pFlags.selected_contacts` | `backend.model.story.isSelectedContacts` | `boolean` |
| `storyItem.pFlags.edited` | `backend.model.story.isEdited` | `boolean` |
| `allStories.pFlags.has_more` | `backend.model.story.hasMore` | `boolean` |
| Loaded gift and current peer | `backend.model.gift.wrap` | WrappedGift |
| Service message and current peer | `backend.model.gift.fromMessage` | WrappedGift or undefined |
| Web page and current peer | `backend.model.gift.fromWebPage` | WrappedGift or undefined |
| `starGift`, `starGiftUnique` | `backend.model.gift.kind` | `GiftKind` |
| `starGiftUnique` | `backend.model.gift.isUnique` | `boolean` |
| `starGift` | `backend.model.gift.isRegular` | `boolean` |
| `starGift.pFlags.auction` | `backend.model.gift.isAuction` | `boolean` |
| `starGift.pFlags.birthday` | `backend.model.gift.isBirthday` | `boolean` |
| `starGiftUnique.pFlags.crafted` | `backend.model.gift.isCrafted` | `boolean` |
| `starGift.pFlags.require_premium` | `backend.model.gift.isRequirePremium` | `boolean` |
| `starGiftUnique.pFlags.resale_ton_only` | `backend.model.gift.isResaleTonOnly` | `boolean` |
| `starGiftValue.pFlags.last_sale_on_fragment` | `backend.model.gift.isLastSaleOnFragment` | `boolean` |
| `savedStarGift.pFlags.unsaved` | `backend.model.gift.isSavedUnsaved` | `boolean` |
| `savedStarGift.pFlags.name_hidden` | `backend.model.gift.isSavedNameHidden` | `boolean` |
| `savedStarGift.pFlags.pinned_to_top` | `backend.model.gift.isSavedPinnedToTop` | `boolean` |
| `savedStarGift.pFlags.can_upgrade` | `backend.model.gift.canUpgrade` | `boolean` |
| `prepaidGiveaway` | `backend.model.gift.isPrepaidGiveaway` | `boolean` |
| `prepaidStarsGiveaway` | `backend.model.gift.isPrepaidStarsGiveaway` | `boolean` |
| `payments.checkedGiftCode` | `backend.model.gift.isCheckedGiftCode` | `boolean` |
| `payments.giveawayInfoResults` | `backend.model.gift.isGiveawayInfoResults` | `boolean` |
| `premiumGiftCodeOption` | `backend.model.gift.isPremiumGiftCodeOption` | `boolean` |
| `premiumGiftOption.pFlags.extended` | `backend.model.gift.isOptionExtended` | `boolean` |
| `premiumGiftOption.users === 1` | `backend.model.gift.isSingleUserOption` | `boolean` |
| `getCollectibleName(gift)` | `backend.model.gift.collectibleName` | `string` |
| `getStarGiftSendPolicy(gift, disallowedGifts)` | `backend.model.gift.sendPolicy` | `{allowed, reason}` |
| `savedStarGift.pFlags` (presence) | `backend.model.gift.isSaved` | `boolean` |
| `payments.uniqueStarGiftValueInfo` fields | `backend.model.gift.valueDetails` | `{value, currency, fragmentListedUrl, listedCount, fragmentListedCount, initialSaleDate, initialSaleStars, initialSalePrice, lastSaleDate, lastSalePrice, floorPrice, averagePrice} \| undefined` |
| `payments.starGiftAuctionState` fields | `backend.model.gift.auctionStateDetails` | `{gift, state, userState} \| undefined` |
| `payments.starGiftUpgradePreview` fields | `backend.model.gift.upgradePreviewDetails` | `{prices, nextPrices} \| undefined` |
| `starsAmount`, `starsTonAmount` | `backend.model.payment.amountKind` | `CurrencyAmountKind` |
| `payments.paymentForm`, `payments.paymentFormStars`, `payments.paymentFormStarGift` | `backend.model.payment.formKind` | `PaymentFormKind` |
| `payments.paymentReceipt`, `payments.paymentReceiptStars` | `backend.model.payment.receiptKind` | `PaymentReceiptKind` |
| `payments.paymentResult`, `payments.paymentVerificationNeeded` | `backend.model.payment.resultKind` | `PaymentResultKind` |
| `paymentForm.pFlags.can_save_credentials` | `backend.model.payment.canSaveCredentials` | `boolean` |
| `invoice.pFlags.test` | `backend.model.payment.isInvoiceTest` | `boolean` |
| `invoice.pFlags.recurring` | `backend.model.payment.isInvoiceRecurring` | `boolean` |
| `invoice.pFlags.name_requested` | `backend.model.payment.isNameRequested` | `boolean` |
| `invoice.pFlags.phone_requested` | `backend.model.payment.isPhoneRequested` | `boolean` |
| `invoice.pFlags.email_requested` | `backend.model.payment.isEmailRequested` | `boolean` |
| `invoice.pFlags.shipping_address_requested` | `backend.model.payment.isShippingAddressRequested` | `boolean` |
| `starsTransaction.pFlags.gift` | `backend.model.payment.isTransactionGift` | `boolean` |
| `starsTransaction.pFlags.reaction` | `backend.model.payment.isTransactionReaction` | `boolean` |
| `starsTransaction.pFlags.refund` | `backend.model.payment.isTransactionRefund` | `boolean` |
| `starsRevenueStatus.pFlags.withdrawal_enabled` | `backend.model.payment.isWithdrawalEnabled` | `boolean` |
| `starsTransaction.subscription_period` | `backend.model.payment.transactionSubscriptionPeriod` | `number \| undefined` |
| `dataJSON` | `backend.model.payment.isDataJson` | `boolean` |
| synthetic `starsTransaction` for gift/prize stars bubble | `backend.model.payment.buildGiftStarsTransaction` | TL `StarsTransaction` |
| `starsTransactionPeer*` | `backend.model.payment.transactionPeerKind` | `TransactionPeerKind` |
| `formatStarsAmount(amount, ton)` | `backend.model.payment.formatStarsAmount` | `number \| object` |
| `paymentForm` / `paymentReceipt` details | `backend.model.payment.formDetails` | `{formId, invoice, providerPeerId, url, nativeProvider, nativeParams, savedInfo, savedCredentials, additionalMethods, shipping, tipAmount, credentialsTitle, title, description} \| undefined` |
| `invoice` pricing/tip/terms fields | `backend.model.payment.invoiceDetails` | `{currency, prices, maxTipAmount, suggestedTipAmounts, termsUrl} \| undefined` |
| `paymentRequestedInfo` fields | `backend.model.payment.requestedInfoDetails` | `{name, email, phone, shippingAddress} \| undefined` |
| `payments.validatedRequestedInfo` fields | `backend.model.payment.validatedInfoDetails` | `{id, shippingOptions} \| undefined` |
| `account.tmpPassword` | `backend.model.payment.temporaryPasswordDetails` | `{tmpPassword, validUntil} \| undefined` |
| `payments.starsRevenueStatus` fields | `backend.model.payment.revenueStatusDetails` | `{currentBalance, availableBalance, overallRevenue, nextWithdrawalAt} \| undefined` |
| `payments.connectedStarRefBots` / `payments.suggestedStarRefBots` items | `backend.model.payment.starRefBots` | `Array<{url, botPeerId, revenue}>` |
| Stars subscriptions and continuation offset | `backend.model.payment.starsSubscriptionsPage` | `{items, nextOffset}` |
| `payments.starsTransactions` history page | `backend.model.payment.starsTransactionsPage` | `{items, nextOffset}` |
| `premium.boostsStatus` counts | `backend.model.payment.boostsStatusDetails` | `{level, boosts, currentLevelBoosts, nextLevelBoosts} \| undefined` |
| `premium.myBoosts` entries | `backend.model.payment.myBoostsList` | `Array<{slot, peerId, expires, cooldownUntilDate}>` |
| `payments.starsGiveawayOptions` item | `backend.model.payment.starsGiveawayOptionDetails` | `{stars, amount, currency, yearlyBoosts, winners} \| undefined` |
| `help.premiumPromo` details | `backend.model.payment.premiumPromoDetails` | `{videoSections, videos, statusText, statusEntities, periodOptions} \| undefined` |
| Group call camera or screen share | `backend.model.call.participantVideo` | `{audioSource, sourceGroups, endpoint} \| undefined` |
| `phone.groupCallStars` / top donors | `backend.model.call.groupCallStarsDetails` | `{totalStars, topDonors} \| undefined` |
| `phoneCallRequested`, `phoneCallWaiting`, `phoneCallAccepted`, `phoneCall`, `phoneCallDiscarded`, `phoneCallEmpty` | `backend.model.call.kind` | `CallKind` |
| `phoneCallDiscardReasonBusy`, `phoneCallDiscardReasonHangup`, `phoneCallDiscardReasonMissed`, `phoneCallDiscardReasonDisconnect` | `backend.model.call.discardReason` | `CallDiscardReason` |
| `groupCall`, `groupCallDiscarded` | `backend.model.call.groupCallKind` | `GroupCallKind` |
| `phoneCall` | `backend.model.call.isPhoneCall` | `boolean` |
| `phoneCallRequested` | `backend.model.call.isRequested` | `boolean` |
| `phoneCallAccepted` | `backend.model.call.isAccepted` | `boolean` |
| `phoneCallDiscarded` | `backend.model.call.isDiscarded` | `boolean` |
| `groupCall` | `backend.model.call.isGroupCall` | `boolean` |
| `groupCallDiscarded` | `backend.model.call.isGroupCallDiscarded` | `boolean` |
| `groupCallMessage` | `backend.model.call.isGroupCallMessage` | `boolean` |
| `groupCall.pFlags.rtmp_stream` | `backend.model.call.isRtmpStream` | `boolean` |
| `phoneCall.pFlags.p2p_allowed` | `backend.model.call.isP2pAllowed` | `boolean` |
| `phoneCall.pFlags.need_debug` | `backend.model.call.needsDebug` | `boolean` |
| `groupCall.pFlags.record_video_active` | `backend.model.call.isRecordVideoActive` | `boolean` |
| `groupCall.default_send_as` | `backend.model.call.defaultSender` | sender peer id, if set |
| `groupCall.pFlags.messages_enabled` | `backend.model.call.areMessagesEnabled` | `boolean` |
| `groupCall.pFlags.can_change_messages_enabled` | `backend.model.call.canChangeMessagesEnabled` | `boolean` |
| `groupCall.pFlags.schedule_start_subscribed` | `backend.model.call.isScheduleStartSubscribed` | `boolean` |
| `groupCall.pFlags.call_active` | `backend.model.call.isCallActive` | `boolean` |
| shallow clone of `groupCall` with copied `pFlags` | `backend.model.call.cloneGroupCall` | TL `GroupCall` |
| `groupCallParticipant.pFlags.muted` | `backend.model.call.isParticipantMuted` | `boolean` |
| `groupCallParticipant.pFlags.muted_by_you` | `backend.model.call.isParticipantMutedByYou` | `boolean` |
| `groupCallParticipant.pFlags.can_self_unmute` | `backend.model.call.canParticipantSelfUnmute` | `boolean` |
| `groupCallParticipant.pFlags.self` | `backend.model.call.isParticipantSelf` | `boolean` |
| `phoneConnectionWebrtc` | `backend.model.call.isWebrtcConnection` | `boolean` |
| `phoneConnectionWebrtc.pFlags.stun` | `backend.model.call.isConnectionStun` | `boolean` |
| `phoneConnectionWebrtc.pFlags.turn` | `backend.model.call.isConnectionTurn` | `boolean` |
| `replyInlineMarkup`, `replyKeyboardMarkup`, `replyKeyboardForceReply`, `replyKeyboardHide` | `backend.model.keyboard.markupKind` | `KeyboardMarkupKind` |
| `keyboardButton*` (all 12 button constructors) | `backend.model.keyboard.buttonKind` | `KeyboardButtonKind` |
| `requestPeerTypeUser`, `requestPeerTypeChat`, `requestPeerTypeBroadcast`, `requestPeerTypeCreateBot` | `backend.model.keyboard.requestPeerKind` | `RequestPeerKind` |
| `inlineQueryPeerType*` (`SameBotPM`, `PM`, `BotPM`, `Chat`, `Megagroup`, `Broadcast`) | `backend.model.keyboard.inlineQueryPeerKind` | `InlineQueryPeerKind` |
| `botInlineResult`, `botInlineMediaResult` | `backend.model.keyboard.inlineResultKind` | `InlineResultKind` |
| `replyMarkup.pFlags.hidden` | `backend.model.keyboard.isHidden` | `boolean` |
| `replyMarkup.pFlags.used` | `backend.model.keyboard.isUsed` | `boolean` |
| `keyboardButtonSwitchInline.pFlags.same_peer` | `backend.model.keyboard.isButtonSamePeer` | `boolean` |
| `button.style.pFlags.bg_danger` | `backend.model.keyboard.isButtonDanger` | `boolean` |
| `button.style.pFlags.bg_primary` | `backend.model.keyboard.isButtonPrimary` | `boolean` |
| `button.style.pFlags.bg_success` | `backend.model.keyboard.isButtonSuccess` | `boolean` |
| `callbackAnswer.pFlags.alert` | `backend.model.keyboard.isCallbackAlert` | `boolean` |
| `botResults.pFlags.gallery` | `backend.model.keyboard.isInlineGallery` | `boolean` |
| `inlineBotSwitchPM` | `backend.model.keyboard.isInlineSwitchPm` | `boolean` |
| `botMenuButton` | `backend.model.keyboard.isBotMenuButton` | `boolean` |
| `requestPeerType.pFlags.bot_participant` | `backend.model.keyboard.isRequestPeerBotParticipant` | `boolean` |
| `requestPeerType.pFlags.creator` | `backend.model.keyboard.isRequestPeerCreatorOnly` | `boolean` |
| `webViewResultUrl` | `backend.model.keyboard.isWebViewResultUrl` | `boolean` |
| `webViewResultUrl.pFlags.fullscreen` | `backend.model.keyboard.isWebViewFullscreen` | `boolean` |
| `webViewResultUrl.pFlags.same_origin` | `backend.model.keyboard.isWebViewSameOrigin` | `boolean` |
| `resolveEphemeralCommand(text, candidates)` | `backend.model.keyboard.resolveEphemeralCommand` | `object` |
| `generateQId(queryId, resultId)` | `backend.model.keyboard.inlineQueryId` | `string` |
| `inlineQueryPeerType*` matching | `backend.model.keyboard.matchesInlinePeerTypes` | `boolean` |
| `authStateSignIn`, `authStateSignQr`, `authStateSignImport`, `authStateAuthCode`, `authStatePassword`, `authStateSignUp` | `backend.model.auth.stateKind` | `AuthStateKind` |
| `auth.authorization`, `auth.authorizationSignUpRequired` | `backend.model.auth.resultKind` | `AuthResultKind` |
| `auth.loginToken`, `auth.loginTokenMigrateTo`, `auth.loginTokenSuccess` | `backend.model.auth.loginTokenKind` | `LoginTokenKind` |
| `auth.sentCode`, `auth.sentCodeSuccess` | `backend.model.auth.sentCodeKind` | `SentCodeKind` |
| `auth.sentCodeType*` (all 10 delivery constructors) | `backend.model.auth.sentCodeDeliveryKind` | `SentCodeDeliveryKind` |
| `account.resetPasswordOk`, `account.resetPasswordRequestedWait`, `account.resetPasswordFailedWait` | `backend.model.auth.resetPasswordResultKind` | `ResetPasswordResultKind` |
| `account.password.pFlags.has_password` | `backend.model.auth.hasPassword` | `boolean` |
| `account.password.pFlags.has_recovery` | `backend.model.auth.hasRecovery` | `boolean` |
| `authorization.pFlags.current` | `backend.model.auth.isCurrentAuthorization` | `boolean` |
| `langPackLanguage.pFlags.beta` | `backend.model.auth.isLanguageBeta` | `boolean` |
| `langPackLanguage.pFlags.official` | `backend.model.auth.isLanguageOfficial` | `boolean` |
| `langPackLanguage.pFlags.rtl` | `backend.model.auth.isLanguageRtl` | `boolean` |
| `help.country.pFlags.hidden` | `backend.model.auth.isCountryHidden` | `boolean` |
| `{_: 'authState*', ...}` construction | `backend.model.auth.createState` | TL `AuthState` |
| `{_: 'auth.sentCode', ...}` construction | `backend.model.auth.createSentCode` | TL `auth.sentCode` |
| `sentCode.type._` (diagnostic label) | `backend.model.auth.sentCodeTypeName` | `string` |
| `authResult._` (diagnostic label) | `backend.model.auth.resultTypeName` | `string` |
| `attachAuthCodePhone(sentCode, phone)` | `backend.model.auth.attachAuthCodePhone` | TL `auth.sentCode` |
| `mapAuthCodeError(error)` | `backend.model.auth.mapAuthCodeError` | `{kind, type, waitTime}` |
| `getInputPasskeyCredential(credential)` | `backend.model.auth.createPasskeyCredential` | TL `InputPasskeyCredential` |
| `poll.pFlags.closed` | `backend.model.poll.isClosed` | `boolean` |
| `poll.pFlags.public_voters` | `backend.model.poll.isPublicVoters` | `boolean` |
| `poll.pFlags.multiple_choice` | `backend.model.poll.isMultipleChoice` | `boolean` |
| `poll.pFlags.quiz` | `backend.model.poll.isQuiz` | `boolean` |
| `poll.pFlags.creator` | `backend.model.poll.isCreator` | `boolean` |
| `poll.pFlags.open_answers` | `backend.model.poll.isOpenAnswers` | `boolean` |
| `poll.pFlags.revoting_disabled` | `backend.model.poll.isRevotingDisabled` | `boolean` |
| `poll.pFlags.shuffle_answers` | `backend.model.poll.isShuffleAnswers` | `boolean` |
| `poll.pFlags.hide_results_until_close` | `backend.model.poll.isHideResultsUntilClose` | `boolean` |
| `poll.pFlags.subscribers_only` | `backend.model.poll.isSubscribersOnly` | `boolean` |
| `pollAnswer.added_by` | `backend.model.poll.answerAuthor` | peer id of the participant who added the answer, if present |
| `pollAnswer` | `backend.model.poll.isPollAnswer` | `boolean` |
| `pollResults.pFlags.can_view_stats` | `backend.model.poll.canViewResultsStats` | `boolean` |
| `isRegularPollMessage(message, isRegularSurface)` | `backend.model.poll.isRegularPollMessage` | `boolean` |
| `{...media, _: 'messageMediaPoll', poll, results}` | `backend.model.poll.buildPollMedia` | TL `MessageMedia.messageMediaPoll` |
| `getPollVoteRestrictionPeerId(message)` | `backend.model.poll.voteRestrictionPeerId` | `PeerId \| undefined` |
| `getActivePollVoteRestriction(options)` | `backend.model.poll.activeVoteRestriction` | `string \| undefined` |
| `isExpiringPollVoteRestriction(restriction)` | `backend.model.poll.isExpiringVoteRestriction` | `boolean` |
| `isPollVoteRestrictionActive(state, now)` | `backend.model.poll.isVoteRestrictionActive` | `boolean` |
| `poll vote error` | `backend.model.poll.parseVoteRestrictionError` | `string \| undefined` |
| `POLL_VOTE_RESTRICTION_EXPIRY` | `backend.model.poll.voteRestrictionExpiryMs` | `number` |
| `notificationSoundDefault`, `notificationSoundNone`, `notificationSoundRingtone`, `notificationSoundLocal` | `backend.model.notification.soundKind` | `NotificationSoundKind` |
| `peerNotifySettings` (`isMuted`) | `backend.model.notification.isMuted` | `boolean` |
| `notifyPeer` | `backend.model.notification.isNotifyPeer` | `boolean` |
| `account.savedRingtones` | `backend.model.notification.isSavedRingtones` | `boolean` |
| `reactionNotificationsFromAll` | `backend.model.notification.isReactionNotificationsFromAll` | `boolean` |
| `chatInvite`, `chatInviteAlready`, `chatInvitePeek`, `chatInviteJoinWebView` | `backend.model.chatInvite.kind` | `ChatInviteKind` |
| `joinChatBotResultApproved`, `joinChatBotResultDeclined`, `joinChatBotResultWebView` | `backend.model.chatInvite.joinBotResultKind` | `JoinChatBotResultKind` |
| `chatInvite.pFlags.channel` | `backend.model.chatInvite.isChannel` | `boolean` |
| `chatInvite.pFlags.broadcast` | `backend.model.chatInvite.isBroadcast` | `boolean` |
| `chatInvite.pFlags.public` | `backend.model.chatInvite.isPublic` | `boolean` |
| `chatInvite.pFlags.megagroup` | `backend.model.chatInvite.isMegagroup` | `boolean` |
| `chatInvite.pFlags.request_needed` | `backend.model.chatInvite.isRequestNeeded` | `boolean` |
| `chatInvite.pFlags.verified` | `backend.model.chatInvite.isVerified` | `boolean` |
| `chatInvite.pFlags.scam` | `backend.model.chatInvite.isScam` | `boolean` |
| `chatInvite.pFlags.fake` | `backend.model.chatInvite.isFake` | `boolean` |
| `chatInviteExported.pFlags.revoked` | `backend.model.chatInvite.isRevoked` | `boolean` |
| `chatInvite.pFlags.can_refulfill_subscription` | `backend.model.chatInvite.canRefulfillSubscription` | `boolean` |
| `chatInviteExported` | `backend.model.chatInvite.isExported` | `boolean` |
| synthetic `channel` peer for invite title icons | `backend.model.chatInvite.toTitlePeer` | TL `Chat.channel` |
| `wallPaper`, `wallPaperNoFile` | `backend.model.wallpaper.kind` | `WallpaperKind` |
| `baseThemeClassic`, `baseThemeDay`, `baseThemeNight`, `baseThemeTinted`, `baseThemeArctic` | `backend.model.wallpaper.baseThemeKind` | `BaseThemeKind` |
| `chatTheme`, `chatThemeUniqueGift` | `backend.model.wallpaper.chatThemeKind` | `ChatThemeKind` |
| `chatThemeUniqueGift` | `backend.model.wallpaper.giftTheme` | Gift title, identifier, link name and theme settings |
| `theme.pFlags.creator` | `backend.model.wallpaper.isCreator` | `boolean` |
| `wallPaper.pFlags.pattern` | `backend.model.wallpaper.isPattern` | `boolean` |
| `wallPaperSettings.pFlags.blur` | `backend.model.wallpaper.isBlur` | `boolean` |
| `wallPaper.pFlags.dark` | `backend.model.wallpaper.isDark` | `boolean` |
| `theme.pFlags.default` | `backend.model.wallpaper.isDefaultTheme` | `boolean` |
| `inputMessagesFilter*` (all 13 search filters) | `backend.model.input.searchFilter` | TL `InputMessagesFilter` |
| `inputFilter._` wire type string | `backend.model.message.searchFilterType` | `string` |
| `inputInvoice*` (including message and slug) | `backend.model.input.invoice` | Opaque checkout invoice, reusable for validation and payment |
| `inputStorePayment*` (all 5 store payment purposes) | `backend.model.input.storePayment` | TL `InputStorePaymentPurpose` |
| `inputPaymentCredentials`, `inputPaymentCredentialsSaved` | `backend.model.input.paymentCredentials` | TL `InputPaymentCredentials` |
| `inputPrivacyKey*` (all 14 privacy keys) | `backend.model.input.privacyKey` | TL `InputPrivacyKey` |
| `inputPrivacyValue*` (all 10 privacy rule inputs) | `backend.model.input.privacyRule` | TL `InputPrivacyRule` |
| `inputMediaDocument`, `inputMediaStory`, `inputMediaTodo`, `inputMediaWebPage` | `backend.model.input.media` | TL `InputMedia` |
| `inputReplyToMessage`, `inputReplyToEphemeralMessage`, `inputReplyToStory` | `backend.model.input.replyTarget` | TL `InputReplyTo` |
| `inputGroupCall`, `inputGroupCallInviteMessage`, `inputGroupCallSlug`, `inputGroupCallStream` | `backend.model.input.groupCallRef` | TL `InputGroupCall` / stream |
| `inputGeoPoint` | `backend.model.input.geoPoint` | TL `InputGeoPoint` |
| `inputCollectibleUsername`, `inputCollectiblePhone` | `backend.model.input.collectible` | TL `InputCollectible` |
| `inputWebFileLocation`, `inputWebFileGeoPointLocation` | `backend.model.input.webFileLocation` | TL `InputWebFileLocation` |
| `inputNotifyUsers`, `inputNotifyChats`, `inputNotifyBroadcasts` | `backend.model.input.notifyScope` | TL `InputNotifyPeer` |
| `inputPeerNotifySettings` | `backend.model.input.notifySettings` | TL `InputPeerNotifySettings` |
| `inputStickerSetID`, `inputStickerSetEmojiDefaultStatuses`, `inputStickerSetTonGifts` | `backend.model.input.stickerSetRef` | TL `InputStickerSet` |
| `inputEmojiStatusCollectible` | `backend.model.input.emojiStatusCollectible` | TL `InputEmojiStatus` |
| `inputUserFromMessage`, `inputChannelFromMessage` | `backend.model.input.peerFromMessage` | TL `InputUser` / `InputChannel` |
| `inputPeerEmpty` | `backend.model.input.emptyPeer` | TL `InputPeer.inputPeerEmpty` |
| `channelParticipants*` (admins, recent, search, kicked, banned, bots, mentions) | `backend.model.input.participantsFilter` | `{filterKind, query?}` |
| `paymentRequestedInfo`, `postAddress` | `backend.model.input.paymentRequestedInfo` | TL `PaymentRequestedInfo` |
| `starsAmount`, `starsTonAmount` | `backend.model.input.currencyAmount` | TL `StarsAmount` |
| `textWithEntities` | `backend.model.input.textWithEntities` | TL `TextWithEntities` |
| `todoItem` | `backend.model.input.todoItem` | TL `TodoItem` |
| `globalPrivacySettings` | `backend.model.input.globalPrivacySettings` | TL `GlobalPrivacySettings` |
| `birthday` | `backend.model.input.birthday` | TL `Birthday` |
| `emailVerificationCode` | `backend.model.input.emailVerificationCode` | TL `EmailVerification` |
| `reactionPaid`, `reactionCustomEmoji`, `reactionEmoji`, `reactionEmpty` | `backend.model.input.reaction` | TL `Reaction` |
| `reactionCount` | `backend.model.input.reactionCount` | TL `ReactionCount` |
| `sendMessage*Action` | `backend.model.input.typingAction` | TL `SendMessageAction` |
| `draftMessage` | `backend.model.input.draft` | TL `DraftMessage` |
| `getGroupStickerSet(chatFull, isEmoji)` | `backend.model.peer.groupStickerSet` | `StickerSet \| undefined` |
| `getParticipantsCount(chatFull)` | `backend.model.peer.participantsCount` | `number` |
| `getPeerAvatarColorByPeer(peer)` | `backend.model.peer.avatarColor` | `string \| undefined` |
| `getPeerColorIndexByPeer(peer)` | `backend.model.peer.colorIndex` | `number` |
| `getPeerColorIndexById(peer.id)` | `backend.model.peer.defaultColorIndex` | `number` |
| `attachMenuPeerType*` (`SameBotPM`, `BotPM`, `PM`, `Chat`, `Broadcast`) | `backend.model.peer.attachMenuPeerKind` | `AttachMenuPeerKind` |
| `getPeerColorsByPeer(peer)` | `backend.model.peer.colors` | `string[]` |
| `peerColorCollectible` | `backend.model.peer.isColorCollectible` | `boolean` |
| `canEditAdmin(chat, participant, myId)` | `backend.model.participant.canEditAdmin` | `boolean` |
| `choosePhotoSize(photo, w, h, useBytes, pushDocSize)` | `backend.model.media.choosePhotoSize` | `PhotoSize` |
| `chooseProfileVideoSize(photo, want)` | `backend.model.media.chooseProfileVideoSize` | `VideoSize \| undefined` |
| `getStickerEffectThumb(doc)` | `backend.model.media.stickerEffectThumb` | `VideoSize \| undefined` |
| `getDocumentURL(doc, options)` | `backend.model.media.documentUrl` | `string` |
| `getDownloadMediaDetails(options)` | `backend.model.media.downloadDetails` | `{fileName, downloadOptions}` |
| `isWebDocument(entity)` | `backend.model.media.isWebDocument` | `boolean` |
| `isWebFileLocation(entity)` | `backend.model.media.isWebFileLocation` | `boolean` |
| `documentAttributeCustomEmoji.stickerset` | `backend.model.media.customEmojiStickerSet` | `InputStickerSet \| undefined` |
| `documentAttributeCustomEmoji.pFlags.text_color` (on doc) | `backend.model.media.isCustomEmojiTextColor` | `boolean` |
| `documentAttributeAudio` (non-voice) | `backend.model.media.musicAttribute` | `DocumentAttribute \| undefined` |
| `{_: 'photoSize', w, h, size, type}` | `backend.model.media.createPhotoSize` | TL `PhotoSize` |
| `{_: 'document', id, attributes: []}` | `backend.model.media.createPlaceholderDocument` | TL `Document` |
| `canSaveMessageMedia(message, noForwards)` | `backend.model.message.canSaveMedia` | `boolean` |
| `message.peerId ?? getPeerId(message.peer_id)` | `backend.model.message.peerId` | `PeerId \| undefined` |
| `searchPostsFlood` | `backend.model.message.searchPostsFloodDetails` | `{remains, totalDaily, waitTill, starsAmount}` |
| `businessRecipients` | `backend.model.peer.businessRecipientsDetails` | `{users, excludeUsers}` |
| `boost` | `backend.model.peer.boostDetails` | `{peerId, stars, multiplier, expires}` |
| `boostsStatus` | `backend.model.peer.boostsStatusDetails` | `{level, boosts, nextLevelBoosts, boostUrl}` |
| `statsDateRangeDays` | `backend.model.peer.statsPeriod` | `{minDate, maxDate}` |
| `statsGraph*` | `backend.model.peer.statsGraphDetails` | `{data, token, zoomToken, error, empty}` |
| `postInteractionCounters*` | `backend.model.peer.statsInteractionDetails` | `{msgId, storyId, views, forwards, reactions}` |
| `statsGroupTop*` | `backend.model.peer.statsTopMemberDetails` | `{peerId, messages, avgChars, deleted, banned, kicked, invitations}` |
| `stats.*Stats` | `backend.model.peer.statsOverviewDetails` | `{period, graphs, followers, members, ..., topPosters, topAdmins, topInviters}` |
| `statsAbsValueAndPrev` / `statsPercentValue` | `backend.model.peer.statsValueDetails` | `{current, previous, approximate, part, total}` |
| `getMessageSenderPeerIdOrName(message)` | `backend.model.message.senderPeerIdOrName` | `{peerId} \| {fromName} \| undefined` |
| `inputMessagesFilter*` -> `SearchFilterKind` | `backend.model.message.searchFilterKind` | `SearchFilterKind` |
| `messages, SearchFilterKind` | `backend.model.message.filterMessages` | `message[]` |
| `inputGroupCall` | `backend.model.call.isInputGroupCall` | `boolean` |
| `inputGroupCall.access_hash` | `backend.model.call.inputGroupCallAccessHash` | `string \| undefined` |
| `getStarGiftMessageTextDetails(message, action, myId)` | `backend.model.gift.messageTextDetails` | `{direction, fromId}` |
| `{_: 'dataJSON', data}` | `backend.model.payment.createDataJson` | TL `DataJSON` |
| `{_: 'theme', id, settings, ...}` | `backend.model.wallpaper.createSyntheticTheme` | TL `Theme` |
| `inputDocument` | `backend.model.input.document` | TL `InputDocument` |
| `chatBannedRights` | `backend.model.input.chatBannedRights` | `Restrictions` |
| `emojiStatus` | `backend.model.input.emojiStatus` | TL `EmojiStatus` |
| `globalPrivacySettings.disallowed_gifts.pFlags.<flag>` | `backend.model.privacy.isGiftDisallowed` | `boolean` |
| `getPrivacyRulesDetails(rules)` | `backend.model.privacy.rulesDetails` | `PrivacyRulesDetails` |
| clone + update `globalPrivacySettings` | `backend.model.privacy.applyGlobalSettings` | TL `GlobalPrivacySettings` |
| `passwordState.current_algo._` comparison | `backend.model.auth.samePasswordAlgo` | `boolean` |
| `emailVerifyPurposeLoginChange` / `LoginSetup` | `backend.model.input.emailVerifyPurpose` | TL `EmailVerifyPurpose` |
| `getInputPasskeyCredential(credential)` | `backend.model.input.passkeyCredential` | TL `InputPasskeyCredential` |
| `rights.pFlags.<flag>` | `backend.model.peer.hasRightsFlag` | `boolean` |
| `combineParticipantBannedRights(chat, rights)` | `backend.model.peer.combineBannedRights` | `Restrictions` |
| `limitBotAdminRights(chat, rights)` | `backend.model.peer.limitBotAdminRights` | `AdminRights` |
| `channelFull.pFlags.participants_hidden` | `backend.model.peer.areParticipantsHidden` | `boolean` |
| build `chatAdminRights` from neutral flags | `backend.model.peer.buildAdminRights` | `AdminRights` |
| `channelParticipant*` check | `backend.model.participant.isChannelParticipant` | `boolean` |
| `channelParticipantBanned` | `backend.model.participant.isBannedRecord` | `boolean` |
| `channelParticipant` | `backend.model.participant.isRegularChannelMember` | `boolean` |
| `channelParticipant` / `chatParticipant` | `backend.model.participant.isRegularMember` | `boolean` |
| admin `promoted_by` / `inviter_id` | `backend.model.participant.promotedByUserId` | `UserId \| undefined` |
| `chatAdminRights` | `backend.model.input.chatAdminRights` | `AdminRights` |
| `getPeerEditableUsername(peer)` | `backend.model.peer.editableUsername` | `string \| undefined` |
| `{_: 'channelLocation', geo_point, address}` | `backend.model.peer.createChannelLocation` | TL `ChannelLocation` |
| `dialogFilter.pFlags.<key>` | `backend.model.dialog.hasFolderFlag` | `boolean` |
| empty `dialogFilter` draft | `backend.model.dialog.createEmptyFolder` | TL `DialogFilter` |
| toggle `dialogFilter.pFlags.<key>` | `backend.model.dialog.toggleFolderFlag` | TL `DialogFilter` |
| apply include/exclude category flags on `dialogFilter` | `backend.model.dialog.applyFolderCategoryFlags` | TL `DialogFilter` |
| promote `dialogFilter` to `dialogFilterChatlist` | `backend.model.dialog.toChatlistFilter` | TL `DialogFilterChatlist` |
| `chatReactionsAll` / `Some` / `None` | `backend.model.reaction.createChatReactions` | TL `ChatReactions` |
| `notificationSoundDefault` / `None` / `Ringtone` | `backend.model.notification.createSound` | TL `NotificationSound` |
| `reactionNotificationsFromAll` / `Contacts` | `backend.model.notification.createReactionNotifyFrom` | TL `ReactionNotificationsFrom` |
| `reactionsNotifySettings` | `backend.model.notification.createReactionsNotifySettings` | TL `ReactionsNotifySettings` |
| `{...settings, _: 'peerNotifySettings'}` | `backend.model.notification.toPeerNotifySettings` | TL `PeerNotifySettings` |
| clone + update `inputPeerNotifySettings` | `backend.model.notification.toInputNotifySettings` | TL `InputPeerNotifySettings` |
| solid color `wallPaperNoFile` | `backend.model.wallpaper.createColorWallPaper` | TL `WallPaperNoFile` |
| wallpaper with updated `settings.pFlags.blur` | `backend.model.wallpaper.withBlur` | TL `WallPaper` |
| clone + toggle `autoDownloadSettings.pFlags.disabled` | `backend.model.privacy.setAutoDownloadDisabled` | TL `AutoDownloadSettings` |
| clone + toggle `authorization.pFlags.call_requests_disabled` | `backend.model.auth.withAuthorizationCallRequestsDisabled` | TL `Authorization` |
| `messages.allStickers` | `backend.model.media.isAllStickersResult` | `boolean` |
| `getStickerSetInputByStickerSet(set)` | `backend.model.input.stickerSetBySet` | TL `InputStickerSet` |
| `getPeerPhoto(peer)` | `backend.model.peer.photo` | `Photo \| undefined` |
| `getCommunityAddMode(community.default_banned_rights)` | `backend.model.peer.communityAddMode` | `'all' \| 'admins'` |
| `value._ === 'boolFalse'` | `backend.model.peer.isBoolFalse` | `boolean` |
| `{_: 'businessBotRights', pFlags}` | `backend.model.peer.createBusinessBotRights` | TL `BusinessBotRights` |
| `connectedBot.rights.pFlags.<flag>` | `backend.model.peer.hasBusinessBotRight` | `boolean` |
| `message.action._` human label | `backend.model.message.serviceActionLabel` | `string` |
| `privacyKey._` | `backend.model.privacy.privacyKeyKind` | `PrivacyKeyKind \| undefined` |
| `notifyUsers` / `notifyChats` / `notifyBroadcasts` | `backend.model.notification.notifyScopeKind` | `NotifyScopeKind \| undefined` |
| `userEmpty`, `chatEmpty`, `chatForbidden`, `channelForbidden`, `pFlags.deleted` | `backend.model.peer.isUnavailable` | `boolean` |
| `getLinkedCommunityId(peer)` | `backend.model.peer.linkedCommunityId` | `ChatId \| undefined` |
| `getCommunityLinkedPeerKind(peer, linked, dialog)` | `backend.model.peer.communityLinkedPeerKind` | `string` |
| `profileTab*` (posts, gifts, media, files, music, voice, links, gifs) | `backend.model.peer.profileTabKind` | `ProfileTabKind` |
| `forumTopic.pFlags.closed` | `backend.model.dialog.isClosed` | `boolean` |
| `groupCall.pFlags.join_muted` | `backend.model.call.isJoinMuted` | `boolean` |
| `groupCallParticipant.pFlags.left` | `backend.model.call.isParticipantLeft` | `boolean` |
| `documentAttributeAudio` (music or voice) | `backend.model.media.audioAttribute` | `DocumentAttribute \| undefined` |
| `profileTab*` | `backend.model.input.profileTab` | TL `ProfileTab` |
| `messages.searchCounter` | `backend.model.input.searchCounter` | TL `messages.searchCounter` |
| `dialog` placeholder | `backend.model.input.dialogPlaceholder` | TL `Dialog` |
| `webPage` preview | `backend.model.input.webPagePreview` | TL `WebPage` |
| `communityRequest.pFlags.visible` | `backend.model.peer.isCommunityRequestVisible` | `boolean` |
| `inputStarGiftEquals(item, input)` | `backend.model.gift.equalsInput` | `boolean` |
| `updateStarGift(item, event)` | `backend.model.gift.applyUpdate` | `void` |
| clone gift item with updated `saved.pFlags.pinned_to_top` | `backend.model.gift.withSavedPinned` | `MyStarGift` |
| `dialogFilter.pFlags.{exclude_read,exclude_muted,contacts,bots,broadcasts,groups,non_contacts}` | `backend.model.dialog.folderFlags` | `{excludeRead, excludeMuted, contacts, bots, broadcasts, groups, nonContacts}` |
| `{_: 'dialogFilter', id}` | `backend.model.input.dialogFilter` | TL `DialogFilter` |
| `{_: 'businessBotRecipients', pFlags, users, exclude_users}` | `backend.model.input.businessBotRecipients` | TL `BusinessBotRecipients` |
| `chatFull.pFlags.antispam` | `backend.model.peer.isAntispam` | `boolean` |
| `isCommunityAdminCandidate(peer)` | `backend.model.peer.isCommunityAdminCandidate` | `boolean` |
| `{_: 'statsAbsValueAndPrev', current, previous: 0, approximate}` | `backend.model.peer.createAbsStats` | TL `StatsAbsValueAndPrev` |
| `combineParticipantBannedRights(chat, rights)` | `backend.model.participant.combineBannedRights` | `Restrictions` |
| `rights.pFlags[key]` | `backend.model.participant.hasRightFlag` | `boolean` |
| `{_: 'channelParticipantBanned', ...}` | `backend.model.participant.createBanned` | `Participant` |
| clone `message` and mark embedded poll closed | `backend.model.message.cloneWithClosedPoll` | TL `Message` |
| `isCollectibleUsername(peer, username)` | `backend.model.peer.isCollectibleUsername` | `boolean` |
| `getPeerPhoto(peer)` | `backend.model.peer.photo` | `ChatPhoto \| UserProfilePhoto \| undefined` |
| `peer.pFlags.hidden` | `backend.model.peer.isHidden` | `boolean` |
| `adminLogEvent.action._` (action type name) | `backend.model.participant.adminLogActionType` | `string \| undefined` |
| `peer.title` or `first_name + last_name` | `backend.model.peer.title` | `string` |
| `user.first_name` | `backend.model.peer.firstName` | `string` |
| `user.last_name` | `backend.model.peer.lastName` | `string` |
| `channelFull.pFlags.can_delete_channel` | `backend.model.peer.canDeleteChannel` | `boolean` |
| `username.pFlags.disabled` | `backend.model.peer.isUsernameDisabled` | `boolean` |
| `attachMenuBot.peer_types` matching `bots`/`users`/`groups`/`channels` | `backend.model.peer.supportsAttachMenuPeerType` | `boolean` |
| `messages.messagesNotModified` | `backend.model.message.isMessagesNotModified` | `boolean` |
| `messages.messages` | `backend.model.message.isMessagesComplete` | `boolean` |
| `{_: 'messageRange', min_id, max_id}` | `backend.model.message.createRange` | TL `MessageRange` |
| Contact export | `backend.model.peer.exportContact` | `{id, firstName, lastName, username, phoneNumber}` |
| `getPinnedIndexByPosition(position)` | `backend.model.dialog.pinnedIndex` | `number` |
| `chatlistUpdates.missing_peers` / `chatlistInvite.missing_peers` | `backend.model.dialog.chatlistMissingPeers` | `Peer[]` |
| `typingAction` (`msg_id`, `emoticon`, `interaction.data`) | `backend.model.message.typingActionDetails` | `{messageId, emoticon, interactionData} \| undefined` |
| Mini App button changes | `backend.model.keyboard.webViewButtonPatch` | Only supplied button properties |
| Mini App download request | `backend.model.keyboard.webViewDownload` | `{url, fileName}` |
| `webViewResult.query_id` | `backend.model.keyboard.webViewQueryId` | `string \| undefined` |
| `updateJoinChatWebViewDecision` | `backend.model.chatInvite.joinWebViewDecisionDetails` | `{queryId, peerId, result, url} \| undefined` |
| `canRemoveCommunityPeer(community, peer)` | `backend.model.peer.canRemoveCommunityPeer` | `boolean` |
| `getBotAddToChatScope(link, rights)` | `backend.model.peer.botAddToChatScope` | `string \| undefined` |
| `parseBotAdminRights(value)` | `backend.model.peer.parseBotAdminRights` | `AdminRights` |
| `location.file_reference` | `backend.model.media.hasFileReference` | `boolean` |
| `{_: 'langPackDifference', lang_code, version, from_version, strings}` | `backend.model.auth.createLangPack` | TL `LangPackDifference` |
| `langPackDifference` fields | `backend.model.auth.langPackDetails` | `{langCode, fromVersion, version, strings, countries}` |
| `{_: 'langPackString' \| 'langPackStringPluralized', key, ...}` | `backend.model.auth.createLangPackString` | TL `LangPackString` |
| `langPackString*` resolved text for plural form | `backend.model.auth.resolveLangPackString` | `string \| undefined` |
| `country.default_name, country.name` | `backend.model.auth.countryTranslation` | `{key, value} \| undefined` |
| `{_: 'chatlists.chatlistInviteAlready', ...}` | `backend.model.dialog.createChatlistInviteAlready` | TL `chatlists.ChatlistInviteAlready` |
| `stickerSet.thumbs` (`'a'` / `'v'` / photo) | `backend.model.media.stickerSetThumbDownloadOptions` | `{fileName, downloadOptions} \| undefined` |
| `storyItem` rights (`StoryRight`: `SEND`, `EDIT`, `DELETE`, `PIN`, `ARCHIVE`) | `backend.model.story.hasRights` | `boolean` |
| selected stories modification capabilities | `backend.model.story.canModify` | `{cantPin: boolean, cantDelete: boolean}` |
