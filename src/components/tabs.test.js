import Tabs from '@components/tabs';

describe('tabs menu refs', () => {
  it('invokes a menu ref once after the menu children are attached', () => {
    const child = document.createElement('span');
    const ref = vi.fn();
    const menu = Tabs.Menu({children: child, ref});

    expect(ref).toHaveBeenCalledTimes(1);
    expect(ref).toHaveBeenCalledWith(menu);
    expect(menu.firstElementChild).toBe(child);
  });
});
