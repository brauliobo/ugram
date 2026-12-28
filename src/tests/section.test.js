import {afterEach, describe, expect, it, vi} from 'vitest';
import Section from '@components/section';

afterEach(() => {
  document.body.replaceChildren();
});

describe('Section', () => {
  it('invokes its ref callback once', () => {
    const mount = document.createElement('div');
    const ref = vi.fn();
    document.body.append(mount);
    const section = Section({ref, children: 'Content'});
    mount.append(section);
    expect(ref).toHaveBeenCalledTimes(1);
    expect(ref.mock.calls[0][0]).toBe(mount.firstElementChild);
  });

  it('can render its caption above the section content', () => {
    const mount = document.createElement('div');
    document.body.append(mount);
    const captionEl = document.createElement('span');
    captionEl.dataset.testid = 'caption';
    captionEl.textContent = 'Caption';
    const contentEl = document.createElement('span');
    contentEl.dataset.testid = 'content';
    contentEl.textContent = 'Content';
    mount.append(Section({caption: captionEl, captionTop: true, children: contentEl}));
    const caption = mount.querySelector('[data-testid="caption"]');
    const content = mount.querySelector('[data-testid="content"]');
    expect(caption.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('can render only a caption without an empty content section', () => {
    const mount = document.createElement('div');
    document.body.append(mount);
    mount.append(Section({caption: 'RemovedUsers', noContent: true}));
    const section = mount.firstElementChild;
    expect(section.childElementCount).toBe(1);
    expect(section.firstElementChild.classList.contains('sidebar-left-section-caption')).toBe(true);
  });
});
