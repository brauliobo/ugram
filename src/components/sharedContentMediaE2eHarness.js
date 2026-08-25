import Badge from '@components/badge';
import GeoPin from '@components/geoPin';
import MediaHeader from '@components/mediaHeader';
import {Spinner} from '@components/spinner';
import Slideshow from '@components/slideshow';
import {AvatarNew} from '@components/avatarNew';

export function mountSharedContentMediaE2eHarness() {
  const host = document.createElement('section');
  host.className = 'shared-content-media-e2e-host';
  host.dataset.testid = 'shared-content-media-host';

  const badge = Badge({children: '3', color: 'primary'});
  badge.dataset.testid = 'shared-content-media-badge';
  const spinner = Spinner({stroke: 'currentColor'});
  spinner.dataset.testid = 'shared-content-media-spinner';
  const pin = GeoPin();
  pin.dataset.testid = 'shared-content-media-geo-pin';
  const header = MediaHeader({class: 'shared-content-media-header'});
  header.dataset.testid = 'shared-content-media-header';
  header.append(MediaHeader.Title({children: 'Shared media'}), MediaHeader.Subtitle({children: 'Native DOM'}));
  const avatar = AvatarNew({peerTitle: 'Shared media', size: 48});
  avatar.node.dataset.testid = 'shared-content-media-avatar';
  const slideshow = Slideshow({
    items: ['one', 'two'],
    children: (item) => {
      const element = document.createElement('span');
      element.textContent = item;
      return element;
    }
  });
  slideshow.dataset.testid = 'shared-content-media-slideshow';
  host.append(badge, spinner, pin, header, avatar.node, slideshow);
  document.body.append(host);

  const destroy = () => {
    slideshow.dispose?.();
    avatar.dispose();
    host.remove();
  };
  window.__sharedContentMediaE2E = {destroy, host};
  return {destroy, host};
}
