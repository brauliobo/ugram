import {ref} from 'vue';

export default function useAppearanceAction() {
  const busy = ref(true);
  const failed = ref(false);

  async function run(action) {
    busy.value = true;
    failed.value = false;
    try {
      await action();
    } catch {
      failed.value = true;
    } finally {
      busy.value = false;
    }
  }

  return {busy, failed, run};
}
