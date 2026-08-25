import {ContextMenuDeleteOptionText} from './contextMenuDeleteOptionText';

describe('ContextMenuDeleteOptionText', () => {
  it('renders the plain delete label without a TTL', () => {
    const element = new ContextMenuDeleteOptionText();
    element.feedProps({dateTimestamp: 100, ttlPeriod: 0});

    expect(element.textContent).toContain('Delete');
    expect(element.querySelector('.contextMenuDeleteOptionText__Subtitle')).toBeNull();
  });

  it('renders and cleans the auto-delete countdown', () => {
    const element = new ContextMenuDeleteOptionText();
    element.feedProps({dateTimestamp: Math.floor(Date.now() / 1000), ttlPeriod: 60});
    document.body.append(element);

    expect(element.querySelector('[class*="Subtitle"]')).not.toBeNull();
    expect(element.querySelector('[class*="Icon"]')).not.toBeNull();

    document.body.removeChild(element);
    expect(element.timeElement).toBeUndefined();
  });
});
