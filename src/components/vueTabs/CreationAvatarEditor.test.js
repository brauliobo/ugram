import {nextTick} from 'vue';
import {mountVue} from '@/vue';
import CreationAvatarEditor from '@components/vueTabs/CreationAvatarEditor.vue';

describe('CreationAvatarEditor', () => {
  it('adapts the shared avatar editor to Vue keyboard and cleanup lifecycle', async() => {
    const target = document.createElement('div');
    document.body.append(target);
    const container = document.createElement('button');
    const click = vi.fn();
    container.addEventListener('click', click);
    const upload = {file: vi.fn()};
    const editor = {
      container,
      getUpload: () => upload,
      clear: vi.fn()
    };
    const mounted = mountVue({
      component: CreationAvatarEditor,
      target,
      props: {editor, label: 'Choose photo'}
    });
    const instance = mounted.instance;
    await nextTick();
    const host = target.querySelector('.creation-avatar-editor');
    expect(host.getAttribute('role')).toBe('button');
    expect(host.getAttribute('aria-label')).toBe('Choose photo');
    host.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    expect(click).toHaveBeenCalledOnce();
    expect(instance.getUpload()).toBe(upload);
    mounted.unmount();
    expect(editor.clear).toHaveBeenCalledOnce();
    expect(container.isConnected).toBe(false);
    target.remove();
  });
});
