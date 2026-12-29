import {SliderSuperTabEventable} from '@components/sliderTab';
import {i18n} from '@lib/langPack';
import {avatarNew} from '@components/avatarNew';
import {copyTextToClipboard} from '@helpers/clipboard';
import {formatSystemDateTimestamp} from '@helpers/date';
import {toastNew} from '@components/toast';
import wrapPeerTitle from '@components/wrappers/peerTitle';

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
    wrapPeerTitle({peerId}).then((element) => title.append(element));
  else
    title.textContent = boost.stars ? i18n('Stars', [boost.stars]).textContent : i18n(boost.pFlags?.unclaimed ? 'BoostingUnclaimed' : 'BoostingToBeDistributed').textContent;
  subtitle.textContent = i18n('BoostsExpiration', [boost.multiplier || 1, formatSystemDateTimestamp(boost.expires)]).textContent;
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
    void this.loadBoosts(peerId, content);
  }

  async loadBoosts(peerId, content) {
    const middleware = this.middlewareHelper.get();
    content.replaceChildren();
    const loadingSection = createSection(i18n('Boosts').textContent);
    const statusEl = document.createElement('div');
    statusEl.className = 'sidebar-left-section-caption';
    statusEl.textContent = i18n('Loading').textContent;
    loadingSection.body.append(statusEl);
    content.append(loadingSection.container);

    try {
      const [status, result] = await Promise.all([
        this.managers.appBoostsManager.getBoostsStatus(peerId),
        this.managers.appBoostsManager.getBoostsList({peerId, offset: '', limit: 20, gifts: false})
      ]);
      if(!middleware()) return;
      content.replaceChildren();

      const overviewSection = createSection(i18n('BoostsLevel', [status.level || 0]).textContent);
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
      addMetric(status.boosts || 0, i18n('Boosts').textContent);
      if(status.next_level_boosts !== undefined) {
        addMetric(Math.max(0, status.next_level_boosts - (status.boosts || 0)), i18n('BoostsLevel', [(status.level || 0) + 1]).textContent);
      }
      overviewSection.body.append(grid);
      if(status.boost_url) {
        const linkBtn = document.createElement('button');
        linkBtn.type = 'button';
        linkBtn.className = 'btn-primary btn-transparent primary';
        linkBtn.textContent = status.boost_url.replace(/^https?:\/\//, '');
        linkBtn.onclick = () => {
          void copyTextToClipboard(status.boost_url);
          toastNew({langPackKey: 'LinkCopied'});
        };
        overviewSection.body.append(linkBtn);
      }
      content.append(overviewSection.container);

      const listSection = createSection(i18n('Boosts').textContent);
      const list = document.createElement('div');
      list.className = 'boosts-users-list';
      if(result.boosts?.length) {
        result.boosts.forEach((boost) => appendRow(list, boost, middleware));
      } else {
        const empty = document.createElement('div');
        empty.className = 'boosts-no-boosters sidebar-left-section-caption';
        empty.textContent = i18n('NoResult').textContent;
        list.append(empty);
      }
      listSection.body.append(list);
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
        listSection.body.append(more);
      }
      content.append(listSection.container);
    } catch(error) {
      if(!middleware()) return;
      statusEl.textContent = typeof error === 'string' ? error : error?.type || error?.message || i18n('Error.AnError').textContent;
    }
  }
}
