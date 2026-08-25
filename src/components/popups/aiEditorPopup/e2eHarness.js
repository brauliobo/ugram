import AiEditorPopup from '@components/popups/aiEditorPopup/AiEditorPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {createAiEditorModel} from '@components/popups/aiEditorPopup/model';
import popupStyles from '@components/popups/aiEditorPopup/aiEditorPopup.module.scss';

const sourceText = {_: 'textWithEntities', text: 'Hello world', entities: []};

export function mountAiEditorE2E() {
  const calls = [];
  const launcher = document.createElement('button');
  launcher.dataset.testid = 'ai-editor-launcher';
  launcher.textContent = 'Open editor';
  document.body.append(launcher);
  let activePopup;
  let activeModel;
  let failCompose = false;
  const createdTone = {
    _: 'aiComposeTone',
    id: 8,
    access_hash: 9,
    emoji_id: undefined,
    pFlags: {creator: true},
    prompt: 'Friendly',
    slug: 'friendly',
    title: 'Friendly'
  };
  const managers = {
    aiTonesManager: {
      composeMessageWithAi: async(args) => {
        calls.push(`compose:${args.proofRead ? 'fix' : args.translateTo ? 'translate' : 'style'}`);
        if(failCompose) {
          failCompose = false;
          return {ok: false};
        }
        return {
          ok: true,
          data: {
            resultText: {_: 'textWithEntities', text: 'Corrected result', entities: []},
            diffText: {_: 'textWithEntities', text: 'Corrected diff', entities: []}
          }
        };
      },
      createTone: async(payload) => {
        calls.push(`create:${payload.title}`);
        return {...createdTone, ...payload};
      },
      deleteTone: async() => calls.push('delete-tone'),
      editTone: async(payload) => ({...createdTone, ...payload}),
      fetchExample: async(_tone, number) => ({
        from: {_: 'textWithEntities', text: `Before ${number}`, entities: []},
        to: {_: 'textWithEntities', text: `After ${number}`, entities: []}
      }),
      getTones: async() => [],
      removeSavedTone: async() => calls.push('unsave-tone'),
      saveTone: async(_tone, unsave) => calls.push(unsave ? 'unsave-tone' : 'save-tone')
    },
    apiManager: {
      getAppConfig: async() => ({
        aicompose_tone_examples_num: 2,
        aicompose_tone_prompt_length_max: 32,
        aicompose_tone_saved_limit_default: 1,
        aicompose_tone_title_length_max: 12
      })
    }
  };

  function show({error = false, rtl = false} = {}) {
    activePopup?.forceHide();
    failCompose = error;
    const options = {
      peerId: 7..toPeerId(),
      text: sourceText,
      initialTones: [],
      language: 'en',
      onApply: (text) => calls.push(`apply:${text.text}`),
      setLanguage: () => undefined
    };
    const model = createAiEditorModel(options, {
      compose: managers.aiTonesManager.composeMessageWithAi,
      getTones: managers.aiTonesManager.getTones,
      language: 'en'
    });
    activeModel = model;
    activePopup = createVuePopup({
      animateApp: false,
      className: `${popupStyles.popup} ai-editor-popup`,
      layoutComponent: AiEditorPopup,
      layoutProps: {model, myId: 1..toPeerId(), options},
      managers,
      navigation: false,
      rtl,
      testId: 'fixture-ai-editor'
    });
    activePopup.show(false);
    return activePopup;
  }

  async function showCreate({rtl = false} = {}) {
    const {default: showCreateTonePopup} = await import('@components/popups/aiEditorPopup/createTonePopup');
    return showCreateTonePopup({
      disableEmojiPicker: true,
      initialValues: {emojiId: 77},
      managers,
      onSubmit: managers.aiTonesManager.createTone,
      renderEmoji: (host) => host.append('★'),
      rtl,
      testId: 'fixture-create-tone'
    });
  }

  async function showView({isSaved = false, limit = false, rtl = false} = {}) {
    const {default: showViewTonePopup} = await import('@components/popups/aiEditorPopup/viewTonePopup');
    return showViewTonePopup({
      isSaved,
      managers,
      rtl,
      savedTones: limit ? 1 : 0,
      testId: 'fixture-view-tone',
      tone: {
        ...createdTone,
        pFlags: {},
        example_english: {
          from: {_: 'textWithEntities', text: 'Before 1', entities: []},
          to: {_: 'textWithEntities', text: 'After 1', entities: []}
        }
      }
    });
  }

  const state = {
    calls,
    launcher,
    managers,
    getActiveModelSnapshot: () => activeModel?.getSnapshot(),
    show,
    showCreate,
    showView,
    destroy() {
      activePopup?.forceHide();
      document.querySelectorAll('.vue-popup-host').forEach((host) => host.remove());
      launcher.remove();
      delete window.__aiEditorE2E;
    }
  };
  window.__aiEditorE2E = state;
  return state;
}
