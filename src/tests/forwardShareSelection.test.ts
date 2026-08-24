import {getForwardFooterMode, shouldOpenForumTopicSelector} from '@components/popups/forwardShareSelection';

describe('forward share selection', () => {
  it('keeps forum recipients in the parent grid when topic selection is disabled', () => {
    expect(shouldOpenForumTopicSelector({
      useTopics: false,
      isForum: true,
      isBotforum: false,
      isMonoforum: false
    })).toBe(false);

    expect(shouldOpenForumTopicSelector({
      useTopics: false,
      isForum: false,
      isBotforum: true,
      isMonoforum: false
    })).toBe(false);
  });

  it('preserves topic navigation for pickers that explicitly enable it', () => {
    expect(shouldOpenForumTopicSelector({
      useTopics: true,
      isForum: true,
      isBotforum: false,
      isMonoforum: false
    })).toBe(true);

    expect(shouldOpenForumTopicSelector({
      useTopics: true,
      isForum: false,
      isBotforum: false,
      isMonoforum: true
    })).toBe(true);
  });

  it('switches the footer from copy-link to send after selection', () => {
    expect(getForwardFooterMode({
      canCopyLink: true,
      hasSelection: false,
      hasMessage: false
    })).toBe('copy-link');

    expect(getForwardFooterMode({
      canCopyLink: true,
      hasSelection: true,
      hasMessage: false
    })).toBe('send');

    expect(getForwardFooterMode({
      canCopyLink: false,
      hasSelection: false,
      hasMessage: false
    })).toBe('hidden');
  });
});
