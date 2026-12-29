import {SliderSuperTabEventable} from '@components/sliderTab';
import {i18n} from '@lib/langPack';
import {avatarNew} from '@components/avatarNew';
import wrapPeerTitle from '@components/wrappers/peerTitle';

function days(from, to) {
  return Math.round((to - from) / 86400);
}

function appendRow(list, boost, middleware) {
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'row row-with-padding boosts-user-row';
  const media = document.createElement('span');
  media.className = 'row-media abitbigger';
  const peerId = boost.user_id?.toPeerId?.(false);
  const avatar = avatarNew({peerId, size: 42, middleware});
  media.append(avatar.node);
  const content = document.createElement('span');
  content.className = 'row-content';
  const title = document.createElement('span');
  title.className = 'row-title boosts-user-title';
  const subtitle = document.createElement('span');
  subtitle.className = 'row-subtitle boosts-user-subtitle';
  if(peerId)
    wrapPeerTitle({peerId}).then(element => title.append(element));
  else
    title.textContent = boost.stars ? i18n('Stars', [boost.stars]).textContent : i18n(boost.pFlags?.unclaimed ? 'BoostingUnclaimed' : 'BoostingToBeDistributed').textContent;
  subtitle.textContent = i18n('BoostsExpiration', [boost.multiplier || 1, new Date(boost.expires * 1000).toLocaleDateString()]).textContent;
  content.append(title, subtitle);
  row.append(media, content);
  list.append(row);
  avatar.readyThumbPromise?.catch(() => undefined);
  return row;
}

export function CPrepaidGiveaway({giveaway, clickable = false}) {
  const row = document.createElement('div');
  row.className = `row row-with-padding${clickable ? ' row-clickable' : ''}`;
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
    this.scrollable.append(content);
    const statusEl = document.createElement('div');
    statusEl.className = 'boosts-state';
    statusEl.textContent = i18n('Loading').textContent;
    content.append(statusEl);
    void this.loadBoosts(peerId, content, statusEl);
  }

  async loadBoosts(peerId, content, statusEl) {
    const middleware = this.middlewareHelper.get();
    try {
      const [status, result] = await Promise.all([
        this.managers.appBoostsManager.getBoostsStatus(peerId),
        this.managers.appBoostsManager.getBoostsList({peerId, offset: '', limit: 20, gifts: false})
      ]);
      if(!middleware()) return;
      statusEl.remove();
      const overview = document.createElement('section');
      overview.className = 'section boosts-overview';
      overview.textContent = i18n('BoostsLevel', [status.level]).textContent;
      content.append(overview);
      const list = document.createElement('div');
      list.className = 'boosts-users-list';
      content.append(list);
      result.boosts.forEach((boost) => appendRow(list, boost, middleware));
      if(result.next_offset) {
        const more = document.createElement('button');
        more.className = 'btn btn-primary btn-transparent primary';
        more.textContent = i18n('BoostingShowMoreBoosts').textContent;
        more.onclick = async() => {
          more.remove();
          const next = await this.managers.appBoostsManager.getBoostsList({peerId, offset: result.next_offset, limit: 100, gifts: false});
          if(!middleware()) return;
          next.boosts.forEach((boost) => appendRow(list, boost, middleware));
        };
        content.append(more);
      }
    } catch(error) {
      if(!middleware()) return;
      statusEl.textContent = i18n(typeof error === 'string' ? error : error?.type || error?.message || 'Error.AnError').textContent;
    }
  }
}
