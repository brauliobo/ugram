import {describe, expect, it} from 'vitest';
import {gzipSync} from 'fflate';
import {TLDeserialization, TLSerialization} from '@lib/mtproto/tl_utils';
import Schema from '@lib/mtproto/schema';
import abridgedPacketCodec from '@lib/mtproto/transports/abridged';

const GZIP_PACKED_ID = Schema.MTProto.constructors.find((c) => c.predicate === 'gzip_packed').id;
const RPC_RESULT_ID = Schema.MTProto.constructors.find((c) => c.predicate === 'rpc_result').id;
const STATS_BROADCAST_ID = Schema.API.constructors.find((c) => c.predicate === 'stats.broadcastStats').id;
const STATS_RANGE_ID = Schema.API.constructors.find((c) => c.predicate === 'statsDateRangeDays').id;
const STATS_ABS_ID = Schema.API.constructors.find((c) => c.predicate === 'statsAbsValueAndPrev').id;
const STATS_PCT_ID = Schema.API.constructors.find((c) => c.predicate === 'statsPercentValue').id;
const STATS_GRAPH_ERR_ID = Schema.API.constructors.find((c) => c.predicate === 'statsGraphError').id;
const VECTOR_ID = Schema.MTProto.constructors.find((c) => c.predicate === 'vector').id;

function buildSampleBroadcastStatsBytes() {
  const s = new TLSerialization({mtproto: false});
  s.storeInt(STATS_BROADCAST_ID);
  // period: StatsDateRangeDays
  s.storeInt(STATS_RANGE_ID);
  s.storeInt(1700000000);
  s.storeInt(1700600000);
  // 7x StatsAbsValueAndPrev (followers, views/shares/reactions per post & story)
  for(let i = 0; i < 7; i++) {
    s.storeInt(STATS_ABS_ID);
    s.storeDouble(552 + i);
    s.storeDouble(500 + i);
  }
  // enabled_notifications: StatsPercentValue
  s.storeInt(STATS_PCT_ID);
  s.storeDouble(420);
  s.storeDouble(552);
  // 12x StatsGraph
  for(let i = 0; i < 12; i++) {
    s.storeInt(STATS_GRAPH_ERR_ID);
    s.storeString('none');
  }
  // recent_posts_interactions: Vector<PostInteractionCounters> (empty)
  s.storeInt(VECTOR_ID);
  s.storeInt(0);
  return s.getBytes(true);
}

describe('TLDeserialization gzip_packed rpc_result', () => {
  it('preserves mtproto mode and overrides when outer rpc_result is gzip_packed', () => {
    const innerStatsBytes = buildSampleBroadcastStatsBytes();

    // Build an rpc_result containing stats.broadcastStats, then gzip-pack the ENTIRE rpc_result
    const rpcSer = new TLSerialization({mtproto: true});
    rpcSer.storeInt(RPC_RESULT_ID);
    rpcSer.storeLong('1234567890123456789');
    rpcSer.storeRawBytes(innerStatsBytes);

    const packedOuter = new TLSerialization({mtproto: true});
    packedOuter.storeInt(GZIP_PACKED_ID);
    packedOuter.storeBytes(gzipSync(rpcSer.getBytes(true)));

    let sawOverride = false;
    const deserializer = new TLDeserialization(packedOuter.getBytes(true), {
      mtproto: true,
      override: {
        mt_rpc_result(result, field, activeDeserializer) {
          sawOverride = true;
          result.req_msg_id = activeDeserializer.fetchLong(field + '[req_msg_id]');
          result.result = activeDeserializer.fetchObject('stats.BroadcastStats', field + '[result]');
        }
      }
    });

    const parsed = deserializer.fetchObject('Object', 'INPUT');
    expect(sawOverride).toBe(true);
    expect(parsed._).toBe('rpc_result');
    expect(parsed.req_msg_id).toBe('1234567890123456789');
    expect(parsed.result._).toBe('stats.broadcastStats');
    expect(parsed.result.followers.current).toBe(552);
  });

  it('deserializes inner gzip_packed stats.broadcastStats inside rpc_result', () => {
    const innerStatsBytes = buildSampleBroadcastStatsBytes();

    const rpcSer = new TLSerialization({mtproto: true});
    rpcSer.storeInt(RPC_RESULT_ID);
    rpcSer.storeLong('9876543210987654321');
    rpcSer.storeInt(GZIP_PACKED_ID);
    rpcSer.storeBytes(gzipSync(innerStatsBytes));

    const deserializer = new TLDeserialization(rpcSer.getBytes(true), {
      mtproto: true,
      override: {
        mt_rpc_result(result, field) {
          result.req_msg_id = deserializer.fetchLong(field + '[req_msg_id]');
          result.result = deserializer.fetchObject('stats.BroadcastStats', field + '[result]');
        }
      }
    });

    const parsed = deserializer.fetchObject('Object', 'INPUT');
    expect(parsed._).toBe('rpc_result');
    expect(parsed.result._).toBe('stats.broadcastStats');
    expect(parsed.result.followers.current).toBe(552);
  });

  it('decodes single and coalesced abridged MTProto packets accurately for short and >=127-word payloads', () => {
    const shortPayload = new Uint8Array(16).fill(0x11);
    const largePayload = new Uint8Array(600).fill(0x22); // 150 words >= 127
    const encodedShort = abridgedPacketCodec.encodePacket(shortPayload);
    const encodedLarge = abridgedPacketCodec.encodePacket(largePayload);

    expect(Array.from(abridgedPacketCodec.readPacket(encodedShort))).toEqual(Array.from(shortPayload));
    expect(Array.from(abridgedPacketCodec.readPacket(encodedLarge))).toEqual(Array.from(largePayload));

    const combined = new Uint8Array(encodedShort.length + encodedLarge.length);
    combined.set(encodedShort, 0);
    combined.set(encodedLarge, encodedShort.length);

    const packets = abridgedPacketCodec.readPackets(combined);
    expect(packets).toHaveLength(2);
    expect(Array.from(packets[0])).toEqual(Array.from(shortPayload));
    expect(Array.from(packets[1])).toEqual(Array.from(largePayload));
  });
});
