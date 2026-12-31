import {afterEach, describe, expect, it, vi} from 'vitest';
import GroupCallInstance from '@lib/calls/groupCallInstance';
import {getTelegramInvoker, setTelegramInvoker} from '@/backends/telegram/transport';

const previousInvoker = getTelegramInvoker();
const instances = [];

afterEach(() => {
    instances.splice(0).forEach((instance) => instance.stopSsrcRecovery());
    setTelegramInvoker(previousInvoker);
});

function makeInstance(checkGroupCall, onSsrcRecovery = vi.fn()) {
    setTelegramInvoker((task) => Promise.resolve(checkGroupCall(...task.args)));
    const instance = Object.create(GroupCallInstance.prototype);
    Object.assign(instance, {
        id: 'call-1',
        connections: {
            main: {
                connection: {iceConnectionState: 'connected'},
                sources: {audio: {source: 0xffffffff}}
            },
            presentation: {
                connection: {iceConnectionState: 'connected'},
                sources: {audio: {source: 0x80000001}}
            }
        },
        ssrcRecoveryInFlight: false,
        ssrcRejoinInFlight: false,
        onSsrcRecovery,
        log: {warn: vi.fn()}
    });
    instances.push(instance);
    return {instance, onSsrcRecovery};
}

describe('GroupCallInstance SSRC recovery', () => {
    it('checks unique UInt32 sources and rejoins only missing server sources', async() => {
        const checkGroupCall = vi.fn(async(_id, sources) => [0xffffffff]);
        const {instance, onSsrcRecovery} = makeInstance(checkGroupCall);
        instance.startSsrcRecovery();
        await new Promise((resolve) => setTimeout(resolve));
        expect(checkGroupCall).toHaveBeenCalledWith('call-1', [0xffffffff, 0x80000001]);
        expect(onSsrcRecovery).toHaveBeenCalledWith([0x80000001]);
    });

    it('does not rejoin when every active source is server-seen', async() => {
        const onSsrcRecovery = vi.fn();
        const {instance} = makeInstance(async(_id, sources) => sources, onSsrcRecovery);
        instance.startSsrcRecovery();
        await new Promise((resolve) => setTimeout(resolve));
        expect(onSsrcRecovery).not.toHaveBeenCalled();
    });

    it('deduplicates concurrent checks while one request is in flight', async() => {
        let resolve;
        const checkGroupCall = vi.fn(() => new Promise((done) => {
            resolve = done;
        }));
        const {instance} = makeInstance(checkGroupCall);
        vi.useFakeTimers();
        instance.startSsrcRecovery();
        await vi.advanceTimersByTimeAsync(5000);
        expect(checkGroupCall).toHaveBeenCalledTimes(1);
        resolve([0xffffffff, 0x80000001]);
        vi.useRealTimers();
    });
});
