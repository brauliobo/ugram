import {
  createRingtonesController,
  DEFAULT_RINGTONE_MAX_DURATION,
  DEFAULT_RINGTONE_MAX_SIZE,
  formatRingtoneDuration,
  formatRingtoneSize,
  getRingtoneDuration,
  getRingtoneLimits,
  getRingtoneName,
  keyToSound,
  mapRingtoneApiError,
  soundToKey,
  validateRingtoneFile
} from '@components/vueTabs/ringtonesModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function makeDoc(id, fileName = 'chime.mp3', extra = {}) {
  return {
    _: 'document',
    id,
    size: 42 * 1024,
    attributes: [
      {_: 'documentAttributeFilename', file_name: fileName},
      {_: 'documentAttributeAudio', duration: 3}
    ],
    ...extra
  };
}

function makeFile(overrides = {}) {
  return {
    name: 'tone.mp3',
    type: 'audio/mpeg',
    size: 120 * 1024,
    ...overrides
  };
}

describe('ringtonesModel helpers', () => {
  it('parses ringtone limits from appConfig with safe defaults', () => {
    expect(getRingtoneLimits()).toEqual({
      maxDuration: DEFAULT_RINGTONE_MAX_DURATION,
      maxSize: DEFAULT_RINGTONE_MAX_SIZE,
      maxCount: 100
    });
    expect(getRingtoneLimits({
      ringtone_duration_max: 7,
      ringtone_size_max: 512000,
      ringtone_saved_count_max: 50
    })).toEqual({
      maxDuration: 7,
      maxSize: 512000,
      maxCount: 50
    });
  });

  it('validates file type, size, emptiness, and duration against limits', () => {
    const limits = getRingtoneLimits({ringtone_duration_max: 5, ringtone_size_max: 300 * 1024});
    expect(validateRingtoneFile(makeFile({size: 0}), limits, 2)).toEqual({ok: false, code: 'empty_file'});
    expect(validateRingtoneFile(makeFile({name: 'photo.png', type: 'image/png'}), limits, 2)).toEqual({ok: false, code: 'invalid_type'});
    expect(validateRingtoneFile(makeFile({size: 400 * 1024}), limits, 2)).toMatchObject({ok: false, code: 'size_too_big'});
    expect(validateRingtoneFile(makeFile(), limits, 6.2)).toMatchObject({ok: false, code: 'duration_too_long'});
    expect(validateRingtoneFile(makeFile(), limits, 4.5)).toEqual({ok: true});
    expect(validateRingtoneFile(makeFile({type: '', name: 'bell.ogg'}), limits, 3)).toEqual({ok: true});
  });

  it('extracts ringtone name, duration, and formats metadata', () => {
    const doc = makeDoc('12345', 'morning_bell.ogg');
    expect(getRingtoneName(doc)).toBe('morning_bell');
    expect(getRingtoneDuration(doc)).toBe(3);
    expect(formatRingtoneDuration(3)).toBe('3s');
    expect(formatRingtoneSize(42 * 1024)).toBe('42 KB');
    expect(getRingtoneName({_: 'document', id: '77', attributes: []})).toBe('Sound #77');
  });

  it('round-trips NotificationSound objects to keys and back', () => {
    expect(soundToKey(undefined)).toBe('default');
    expect(soundToKey({_: 'notificationSoundDefault'})).toBe('default');
    expect(soundToKey({_: 'notificationSoundNone'})).toBe('none');
    expect(soundToKey({_: 'notificationSoundRingtone', id: '999'})).toBe('ringtone:999');

    expect(keyToSound('default')).toEqual({_: 'notificationSoundDefault'});
    expect(keyToSound('none')).toEqual({_: 'notificationSoundNone'});
    expect(keyToSound('ringtone:999')).toEqual({_: 'notificationSoundRingtone', id: '999'});
  });

  it('maps Telegram API ringtone errors to structured codes', () => {
    const limits = getRingtoneLimits();
    expect(mapRingtoneApiError({type: 'RINGTONE_DURATION_TOO_LONG'}, limits)).toEqual({
      code: 'duration_too_long',
      maxDuration: limits.maxDuration
    });
    expect(mapRingtoneApiError({type: 'RINGTONE_SIZE_TOO_BIG'}, limits)).toEqual({
      code: 'size_too_big',
      maxSize: limits.maxSize
    });
    expect(mapRingtoneApiError({type: 'RINGTONE_MIME_INVALID'}, limits)).toEqual({
      code: 'invalid_type'
    });
  });
});

describe('createRingtonesController', () => {
  it('loads, uploads, previews, and removes saved ringtones through appAccountManager', async() => {
    const existing = makeDoc('101', 'ping.ogg');
    const uploaded = makeDoc('202', 'sparkle.mp3');
    const audioInstances = [];
    const createAudio = vi.fn((src) => {
      const instance = {
        src,
        volume: 1,
        currentTime: 0,
        play: vi.fn(async() => undefined),
        pause: vi.fn()
      };
      audioInstances.push(instance);
      return instance;
    });
    const appAccountManager = {
      getSavedRingtones: vi.fn(async() => ({_: 'account.savedRingtones', ringtones: [existing]})),
      uploadRingtone: vi.fn(async() => uploaded),
      saveRingtone: vi.fn(async() => true)
    };
    const controller = createRingtonesController({
      managers: ((__m) => { mockBackend({account: {...__m.appAccountManager}}); return __m; })({appAccountManager}),
      getAppConfig: async() => ({ringtone_duration_max: 5, ringtone_size_max: 300 * 1024}),
      downloadMediaURL: async(doc) => `https://cdn.example/${doc.id}.ogg`,
      probeAudioDuration: async() => 2.5,
      createAudio
    });

    await controller.load();
    expect(controller.getSnapshot().isReady).toBe(true);
    expect(controller.getSnapshot().ringtones).toHaveLength(1);

    const added = await controller.uploadFile(makeFile({name: 'sparkle.mp3'}));
    expect(added).toEqual(uploaded);
    expect(appAccountManager.uploadRingtone).toHaveBeenCalledOnce();
    expect(controller.getSnapshot().ringtones.map((d) => d.id)).toEqual(['202', '101']);

    await expect(controller.previewRingtone(uploaded, 0.7)).resolves.toBe(true);
    expect(controller.getSnapshot().playingId).toBe('202');
    expect(audioInstances[0].volume).toBe(0.7);
    expect(audioInstances[0].play).toHaveBeenCalledOnce();

    // Toggling the same ringtone stops preview
    await expect(controller.previewRingtone(uploaded, 0.7)).resolves.toBe(false);
    expect(controller.getSnapshot().playingId).toBe('');
    expect(audioInstances[0].pause).toHaveBeenCalledOnce();

    const removed = await controller.removeRingtone(existing);
    expect(removed).toBe(true);
    expect(appAccountManager.saveRingtone).toHaveBeenCalledWith(existing, true);
    expect(controller.getSnapshot().ringtones.map((d) => d.id)).toEqual(['202']);

    controller.dispose();
  });

  it('rejects oversized or too-long files before calling uploadRingtone', async() => {
    const appAccountManager = {
      getSavedRingtones: vi.fn(async() => ({_: 'account.savedRingtones', ringtones: []})),
      uploadRingtone: vi.fn(),
      saveRingtone: vi.fn()
    };
    const controller = createRingtonesController({
      managers: ((__m) => { mockBackend({account: {...__m.appAccountManager}}); return __m; })({appAccountManager}),
      getAppConfig: async() => ({ringtone_duration_max: 4, ringtone_size_max: 100 * 1024}),
      probeAudioDuration: async() => 8
    });

    await controller.load();
    const res = await controller.uploadFile(makeFile({size: 50 * 1024}));
    expect(res).toBeUndefined();
    expect(controller.getSnapshot().error).toMatchObject({code: 'duration_too_long', maxDuration: 4});
    expect(appAccountManager.uploadRingtone).not.toHaveBeenCalled();
    controller.dispose();
  });
});
