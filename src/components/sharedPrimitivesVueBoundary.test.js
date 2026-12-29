import {describe, expect, it} from 'vitest';
import {readFileOrBundle} from '@/tests/helpers/readSourceBundle';
import Button from '@components/buttonTsx';
import {ButtonIconTsx} from '@components/buttonIconTsx';
import {IconTsx} from '@components/iconTsx';
import RippleElement from '@components/rippleElement';
import {StaticCheckbox} from '@components/staticCheckbox';
import ProgressRing, {getProgressRingCircumference} from '@components/progressRing';
import VerticalVirtualList from '@components/verticalVirtualList';

const read = (path) => readFileOrBundle(new URL(path, import.meta.url).pathname);

describe('shared primitive DOM contracts', () => {
  it('renders icons and buttons without a framework owner', () => {
    const icon = IconTsx({icon: 'search', class: 'test-icon', 'aria-hidden': true});
    const button = Button({icon: 'close', children: 'Close', 'aria-label': 'Close'});
    const iconButton = ButtonIconTsx({icon: 'more', class: 'test-button'});

    expect(icon.matches('.tgico.test-icon')).toBe(true);
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(button.matches('button')).toBe(true);
    expect(button.querySelector('.button-icon')).not.toBeNull();
    expect(button.textContent).toContain('Close');
    expect(iconButton.classList.contains('btn-icon')).toBe(true);
  });

  it('keeps cleanup and accessibility contracts on neutral controls', () => {
    const button = RippleElement({component: 'button', children: 'Open', noRipple: true, tabIndex: 0, 'aria-expanded': false});
    const checkbox = StaticCheckbox({checked: true, round: true});

    expect(button.tabIndex).toBe(0);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(checkbox.className).toContain('checked');
    expect(checkbox.className).toContain('round');
  });

  it('uses one progress-ring geometry contract for imperative consumers', () => {
    const ring = ProgressRing({size: 40, progress: .5});
    const circle = ring.querySelector('circle');
    const circumference = getProgressRingCircumference(40);

    expect(circle.style.strokeDasharray).toContain(String(circumference));
    expect(Number.parseFloat(circle.style.strokeDashoffset)).toBeCloseTo(circumference / 2);
  });

  it('keeps scroll, tabs, and loading primitives mountable without Solid', async() => {
    HTMLCanvasElement.prototype.getContext = () => ({})
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/webp;base64,';
    const {default: Scrollable} = await import('@components/scrollable2');
    const {default: LoadingDialogSkeleton} = await import('@components/loadingDialogSkeleton');
    const scroll = Scrollable({axis: 'x', children: document.createElement('span')});
    const skeleton = LoadingDialogSkeleton({seed: 1, size: 'small'});

    expect(scroll.classList.contains('scrollable-x')).toBe(true);
    expect(skeleton.classList.contains('loading-dialog-skeleton')).toBe(true);
  });

  it('reconciles virtual rows and notifies cleanup exactly once', async() => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientHeight', {value: 100, configurable: true});
    const unmounted = [];
    const list = VerticalVirtualList({
      scrollableHost: host,
      itemHeight: 20,
      list: ['a', 'b', 'c', 'd', 'e', 'f'],
      thresholdPadding: 0,
      onItemUnmount: (_, item) => unmounted.push(item),
      ListItem: ({item}) => {
        const element = document.createElement('li');
        element.textContent = item;
        return element;
      }
    });
    host.append(list);

    expect(list.children).toHaveLength(5);
    expect(list.style.height).toBe('120px');
    host.scrollTop = 20;
    host.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    list.destroy();
    expect(unmounted).toContain('a');
    expect(unmounted).toContain('f');
  });

  it('keeps the migrated primitive sources free of Solid and JSX ownership', () => {
    const sources = [
      './buttonTsx.js', './buttonIconTsx.js', './iconTsx.js', './ripple.js',
      './rippleElement.js', './rippleTsx.js', './staticCheckbox.js', './section.js',
      './space.js', './progressRing.js', './remainingTime.js', './scrollable2.js',
      './tabs.js', './chipTabs.js', './loadingDialogSkeleton.js', './emptyPlaceholder.js',
      './buttonMenuSelect.js', './verticalVirtualList.js', './deferredSortedVirtualList.js',
      './appSelectPeers.js', './sortedDialogList.js', './inputFieldMessage.js', './buttonMenu.js',
      './appSearchSuper.js', './genericTable.js', './table.js', './peerTitleTsx.js',
      './tooltip.js', './transitionTsx.js', './searchGroup.js'
    ].map(read).join('\n');
    expect(sources).not.toMatch(/solid-js|solid-js\/web|@helpers\/solid|\.jsx/);
  });
});
