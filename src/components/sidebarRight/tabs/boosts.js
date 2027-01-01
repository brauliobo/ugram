import confirmationPopup from '@components/confirmationPopup';
import {SliderSuperTabEventable} from '@components/sliderTab';
import {i18n} from '@lib/langPack';
import {avatarNew} from '@components/avatarNew';
import {copyTextToClipboard} from '@helpers/clipboard';
import {formatSystemDateTimestamp} from '@helpers/date';
import PopupElement from '@components/popups';
import PopupBoost from '@components/popups/boost';
import PopupBoostsViaGifts from '@components/popups/boostsViaGifts';
import {toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import backend from '@backend';
import {ChatRight} from '@backend/model';

function createSection(titleText) {
  const container = document.createElement('div');
  container.className = 'sidebar-left-section-container';
  const section = document.createElement('div');
  section.className = 'sidebar-left-section';
  const body = document.createElement('div');
  body.className = 'sidebar-left-section-content';
  if(titleText) {
    const header = document.createElement('div');
    header.className = 'sidebar-left-section-name';
    header.textContent = titleText;
    body.append(header);
  }
  section.append(body);
  container.append(section);
  return {container, body};
}

function boostExpiration(details) {
  return i18n('BoostsExpiration', [details.multiplier || 1, formatSystemDateTimestamp(details.expires)]);
}

async function showUserBoosts(channelId, userId, row, middleware) {
  row.disabled = true;
  try {
    const boosts = await backend.payments.getUserBoosts(channelId, userId);
    if(!middleware()) return;
    const description = document.createElement('div');
    description.className = 'boosts-user-details';
    description.append(await wrapPeerTitle({peerId: userId}));
    for(const boost of boosts) {
      const line = document.createElement('div');
      line.append(boostExpiration(backend.model.peer.boostDetails(boost)));
      description.append(line);
    }
    if(!boosts.length) description.append(i18n('NoResult'));
    if(middleware()) await confirmationPopup({
      titleLangKey: 'Boosts',
      description,
      button: {langKey: 'OK', isCancel: true}
    });
  } catch {
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    row.disabled = false;
  }
}

function appendRow(list, boost, middleware, channelId) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'row row-with-padding boosts-user-row';
  const media = document.createElement('span');
  media.className = 'row-media abitbigger';
  const details = backend.model.peer.boostDetails(boost);
  const peerId = details.peerId;
  const avatar = avatarNew({peerId, size: 42, middleware});
  media.append(avatar.node);
  const content = document.createElement('span');
  content.className = 'row-content';
  const title = document.createElement('span');
  title.className = 'row-title boosts-user-title';
  const subtitle = document.createElement('span');
  subtitle.className = 'row-subtitle boosts-user-subtitle';
  if(peerId)
    wrapPeerTitle({peerId}).then((element) => {
      if(middleware()) title.append(element);
    });
  else
    title.textContent = details.stars ? i18n('Stars', [details.stars]).textContent : i18n(backend.model.peer.isBoostUnclaimed(boost) ? 'BoostingUnclaimed' : 'BoostingToBeDistributed').textContent;
  subtitle.append(boostExpiration(details));
  row.disabled = !peerId || !channelId;
  if(!row.disabled) row.onclick = () => showUserBoosts(channelId, peerId, row, middleware);
  content.append(title, subtitle);
  row.append(media, content);
  list.append(row);
  avatar.readyThumbPromise?.catch(() => undefined);
  return row;
}

export function CPrepaidGiveaway({giveaway, onClick}) {
  const row = document.createElement(onClick ? 'button' : 'div');
  if(onClick) {
    row.type = 'button';
    row.onclick = onClick;
  }
  row.className = `row row-with-padding${onClick ? ' row-clickable' : ''}`;
  row.dataset.testid = 'boosts-prepaid-giveaway';
  const title = document.createElement('span');
  title.className = 'row-title text-bold';
  title.textContent = i18n(giveaway.stars ? 'Stars' : 'BoostingGiveawayMsgInfoPlural1', [giveaway.stars || giveaway.quantity]).textContent;
  const subtitle = document.createElement('span');
  subtitle.className = 'row-subtitle';
  subtitle.textContent = i18n(giveaway.stars ? 'Giveaway.Prepaid.For' : 'Giveaway.Prepaid.Subtitle', [giveaway.quantity, giveaway.months]).textContent;
  row.append(title, subtitle);
  return row;
}

export default class AppBoostsTab extends SliderSuperTabEventable {
  init(peerId) {
    this.container.classList.add('boosts-container');
    this.peerId = peerId;
    this.setTitle('Boosts');
    const content = document.createElement('div');
    content.className = 'boosts-content';
    content.dataset.testid = 'boosts-tab-content';
    this.scrollable.append(content);
    void this.loadBoosts(peerId, content);
  }

  async loadBoosts(peerId, content) {
    const middleware = this.middlewareHelper.get();
    let loadingTimer;
    let statusEl;
    if(!content.childElementCount) {
      loadingTimer = setTimeout(() => {
        if(!middleware() || content.childElementCount) return;
        const loadingSection = createSection(i18n('Boosts').textContent);
        statusEl = document.createElement('div');
        statusEl.className = 'sidebar-left-section-caption';
        statusEl.textContent = i18n('Loading').textContent;
        loadingSection.body.append(statusEl);
        content.append(loadingSection.container);
      }, 150);
    }

    try {
      const [status, result, peer] = await Promise.all([
        backend.payments.getBoostsStatus(peerId),
        backend.payments.getBoostsList({peerId, offset: '', limit: 20, gifts: false}),
        backend.peers.get(peerId)
      ]);
      clearTimeout(loadingTimer);
      if(!middleware()) return;

      const isBroadcast = backend.model.peer.isBroadcast(peer);
      const canPost = backend.model.peer.hasRights(peer, ChatRight.POST_MESSAGES);
      const canCreateGiveaway = !!(isBroadcast && canPost);
      const statusDetails = backend.model.peer.boostsStatusDetails(status);
      const fragment = document.createDocumentFragment();
      const overviewSection = createSection(i18n('BoostsLevel', [statusDetails.level || 0]).textContent);
      const grid = document.createElement('div');
      grid.className = 'statistics-overview';
      const addMetric = (val, label) => {
        const item = document.createElement('div');
        item.className = 'statistics-overview-item';
        const strong = document.createElement('strong');
        strong.className = 'statistics-overview-item-value';
        strong.textContent = String(val);
        const name = document.createElement('span');
        name.className = 'statistics-overview-item-name';
        name.textContent = label;
        item.append(strong, name);
        grid.append(item);
      };
      addMetric(statusDetails.boosts || 0, i18n('Boosts').textContent);
      if(statusDetails.nextLevelBoosts !== undefined) {
        addMetric(Math.max(0, statusDetails.nextLevelBoosts - (statusDetails.boosts || 0)), i18n('BoostsLevel', [(statusDetails.level || 0) + 1]).textContent);
      }
      overviewSection.body.append(grid);
      if(statusDetails.boostUrl) {
        const linkBtn = document.createElement('button');
        linkBtn.type = 'button';
        linkBtn.className = 'btn-primary btn-transparent primary';
        linkBtn.textContent = statusDetails.boostUrl.replace(/^https?:\/\//, '');
        linkBtn.onclick = () => {
          void copyTextToClipboard(statusDetails.boostUrl);
          toastNew({langPackKey: 'LinkCopied'});
        };
        overviewSection.body.append(linkBtn);
      }
      fragment.append(overviewSection.container);

      const actionsSection = createSection();
      const boostBtn = document.createElement('button');
      boostBtn.type = 'button';
      boostBtn.className = 'btn-primary btn-transparent primary';
      boostBtn.dataset.testid = 'boosts-boost-button';
      boostBtn.textContent = i18n(isBroadcast ? 'BoostChannel' : 'BoostGroup').textContent;
      boostBtn.onclick = () => PopupElement.createPopup(PopupBoost, peerId);
      actionsSection.body.append(boostBtn);
      if(canCreateGiveaway) {
        const giveawayBtn = document.createElement('button');
        giveawayBtn.type = 'button';
        giveawayBtn.className = 'btn-primary btn-transparent primary';
        giveawayBtn.dataset.testid = 'boosts-via-gifts-button';
        giveawayBtn.textContent = i18n('BoostsViaGifts.Title').textContent;
        giveawayBtn.onclick = () => PopupElement.createPopup(
          PopupBoostsViaGifts,
          peerId,
          undefined,
          () => void this.loadBoosts(peerId, content)
        ).show();
        actionsSection.body.append(giveawayBtn);
      }
      fragment.append(actionsSection.container);

      const prepaidGiveaways = backend.model.peer.prepaidGiveaways(status);
      if(canCreateGiveaway && prepaidGiveaways?.length) {
        const prepaidSection = createSection(i18n('Giveaway.Prepaid', [prepaidGiveaways.length]).textContent);
        prepaidGiveaways.forEach((giveaway) => {
          prepaidSection.body.append(CPrepaidGiveaway({
            giveaway,
            onClick: () => PopupElement.createPopup(
              PopupBoostsViaGifts,
              peerId,
              giveaway,
              () => void this.loadBoosts(peerId, content)
            ).show()
          }));
        });
        fragment.append(prepaidSection.container);
      }

      const channelId = backend.supports('payments.premium') && backend.model.peer.hasRights(peer, ChatRight.JUST_ADMIN) && peerId;
      const listSection = createSection(i18n('Boosts').textContent);
      const list = document.createElement('div');
      list.className = 'boosts-users-list';
      if(result.boosts?.length) {
        result.boosts.forEach((boost) => appendRow(list, boost, middleware, channelId));
      } else {
        const empty = document.createElement('div');
        empty.className = 'boosts-no-boosters sidebar-left-section-caption';
        empty.textContent = i18n('NoResult').textContent;
        list.append(empty);
      }
      listSection.body.append(list);
      let nextOffset = result.nextOffset;
      if(nextOffset) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'btn btn-primary btn-transparent primary';
        more.dataset.testid = 'boosts-show-more';
        const remaining = result.count - list.childElementCount;
        more.textContent = i18n('BoostingShowMoreBoosts', [remaining]).textContent;
        more.onclick = async() => {
          if(more.disabled || !nextOffset) return;
          more.disabled = true;
          try {
            const next = await backend.payments.getBoostsList({peerId, offset: nextOffset, limit: 100, gifts: false});
            if(!middleware()) return;
            const nextFragment = document.createDocumentFragment();
            (next.boosts || []).forEach((boost) => appendRow(nextFragment, boost, middleware, channelId));
            list.append(nextFragment);
            nextOffset = next.nextOffset;
            if(!nextOffset) {
              more.remove();
            } else {
              const left = next.count - list.childElementCount;
              more.textContent = i18n('BoostingShowMoreBoosts', [left]).textContent;
              more.disabled = false;
            }
          } catch{
            if(middleware()) {
              more.disabled = false;
            }
          }
        };
        listSection.body.append(more);
      }
      fragment.append(listSection.container);
      content.replaceChildren(fragment);
    } catch(error) {
      clearTimeout(loadingTimer);
      if(!middleware()) return;
      const errorMessage = typeof error === 'string' ? error : error?.type || error?.message || i18n('Error.AnError').textContent;
      if(statusEl) {
        statusEl.textContent = errorMessage;
      } else {
        const errorSection = createSection(i18n('Boosts').textContent);
        const errEl = document.createElement('div');
        errEl.className = 'sidebar-left-section-caption';
        errEl.textContent = errorMessage;
        errorSection.body.append(errEl);
        content.replaceChildren(errorSection.container);
      }
    }
  }
}
