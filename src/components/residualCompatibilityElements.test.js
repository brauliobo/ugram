import {afterEach, describe, expect, it, vi} from 'vitest';

vi.mock('@components/buttonMenuToggle', () => ({
  default: ({container, buttons}) => {
    container.__residualButtons = buttons;
    return container;
  }
}));
vi.mock('@components/buttonTsx', () => ({
  default: (props) => {
    const button = document.createElement(props.as || 'button');
    button.className = props.class || '';
    button.append(props.children);
    button.addEventListener('click', props.onClick);
    return button;
  }
}));
vi.mock('@components/lottieAnimation', () => ({
  default: () => {
    const animation = document.createElement('div');
    animation.dispose = vi.fn();
    return animation;
  }
}));
vi.mock('@components/ripple', () => ({default: vi.fn()}));
vi.mock('@lib/langPack', () => ({
  i18n: (key) => document.createTextNode(key)
}));
vi.mock('@lib/lottie/lottieLoader', () => ({default: {}}));

await import('@components/chatTypeMenu/index.js');
await import('@components/emptySearchPlaceholder/index.js');

afterEach(() => document.body.replaceChildren());

describe('native residual custom elements', () => {
  it('keeps chat type selection and external property updates imperative', () => {
    const selected = vi.fn();
    const element = document.createElement('chat-type-menu');
    element.feedProps({selected: 'groups', onChange: selected});
    document.body.append(element);

    expect(element.textContent).toBe('GroupsOnly');
    element.firstElementChild.__residualButtons.find((button) => button.id === 'channels').onClick();
    expect(selected).toHaveBeenCalledWith('channels');
    expect(element.textContent).toBe('ChannelsOnly');
  });

  it('disposes the placeholder animation and replaces its optional action', () => {
    const onAllChats = vi.fn();
    const element = document.createElement('empty-search-placeholder');
    element.feedProps({onAllChats});
    document.body.append(element);
    const animation = element.firstElementChild;

    expect(element.querySelector('button')).not.toBeNull();
    element.querySelector('button').click();
    expect(onAllChats).toHaveBeenCalledOnce();

    element.feedProps({onAllChats: undefined});
    expect(element.querySelector('button')).toBeNull();
    expect(animation.dispose).toHaveBeenCalledOnce();

    element.remove();
    expect(animation.dispose).toHaveBeenCalledOnce();
  });
});
