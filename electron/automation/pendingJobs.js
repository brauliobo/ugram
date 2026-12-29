const {
  appendTimelineEntry,
  buildDeliveriesFromForwardResult,
  cloneDeliveries,
  normalizePeerId,
  resolveTargetPeerTitle,
  sanitizeStatusText
} = require('./ruleNormalizer');
const {extractUrlsFromText} = require('./filters');

function createPendingJobHandlers({
  store,
  albumTimers,
  incomingAlbumBuckets,
  albumDebounceMs,
  now,
  isDestroyed,
  findRule,
  findRun,
  clearSeenKey,
  recordProgress,
  saveStore,
  emitStateChange,
  getState,
  requestTelegramRuntime,
  handleEvent,
  isOnline = null,
  initialOnline = true
}) {
  let telegramOnline = initialOnline !== false;
  let offlineSince = telegramOnline ? null : now();
  const deferredForwardJobIds = new Set();

  function applyOnlineState(nextOnline, {autoResume = true} = {}) {
    const normalized = Boolean(nextOnline);
    const currentTs = now();

    if(!normalized) {
      if(telegramOnline) {
        telegramOnline = false;
        offlineSince = currentTs;
      }
      for(const job of store.pendingJobs) {
        if(job.status !== 'forwarding' && !job.offlinePausedAt) {
          job.offlinePausedAt = currentTs;
        }
      }
      return false;
    }

    if(!telegramOnline) {
      telegramOnline = true;
      const fallbackPauseStart = offlineSince ?? currentTs;
      offlineSince = null;
      let extended = false;

      for(const job of store.pendingJobs) {
        const pauseStart = job.offlinePausedAt ?? fallbackPauseStart;
        const deltaMs = Math.max(0, currentTs - pauseStart);
        if(deltaMs > 0) {
          job.pausedMs = (Number(job.pausedMs) || 0) + deltaMs;
          if(Number.isFinite(job.expiresAt) && job.expiresAt > 0) {
            job.expiresAt += deltaMs;
          }
          extended = true;
        }
        if(job.offlinePausedAt !== undefined) {
          delete job.offlinePausedAt;
        }
      }

      if(extended) {
        saveStore();
        emitStateChange();
      }

      if(autoResume && deferredForwardJobIds.size > 0 && !isDestroyed()) {
        void resumeDeferredForwards();
      }
    }

    return true;
  }

  function isTelegramOnline({autoResume = true} = {}) {
    if(typeof isOnline === 'function') {
      return applyOnlineState(isOnline(), {autoResume});
    }
    return telegramOnline;
  }

  function setTelegramOnline(nextOnline) {
    return applyOnlineState(nextOnline, {autoResume: true});
  }

  async function resumeDeferredForwards() {
    if(!isTelegramOnline({autoResume: false}) || isDestroyed()) {
      return [];
    }
    const jobIds = Array.from(deferredForwardJobIds);
    deferredForwardJobIds.clear();
    const results = [];
    for(const jobId of jobIds) {
      const res = await flushPendingJobForward(jobId);
      if(res) {
        results.push(res);
      }
    }
    return results;
  }

  function getDeferredForwardJobIds() {
    return Array.from(deferredForwardJobIds);
  }

  function pruneExpiredPendingJobs() {
    if(!isTelegramOnline()) {
      const currentTs = now();
      for(const job of store.pendingJobs) {
        if(job.status !== 'forwarding' && !job.offlinePausedAt) {
          job.offlinePausedAt = currentTs;
        }
      }
      return false;
    }

    const currentTs = now();
    let changed = false;

    for(let i = store.pendingJobs.length - 1; i >= 0; i--) {
      const job = store.pendingJobs[i];
      if(job.status === 'forwarding') {
        continue;
      }
      if((job.expiresAt || 0) <= currentTs) {
        const timer = albumTimers.get(job.id);
        if(timer) {
          clearTimeout(timer);
          albumTimers.delete(job.id);
        }
        deferredForwardJobIds.delete(job.id);
        store.pendingJobs.splice(i, 1);
        const rule = findRule(job.ruleId);
        if(rule) {
          rule.stats.failed += 1;
        }
        const run = findRun(job.runId);
        clearSeenKey(job.seenKey || run?.seenKey);
        if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
          run.status = 'failed';
          run.error = 'Timed out waiting for Telegram chat reply';
          run.finishedAt = currentTs;
          appendTimelineEntry(run, {at: currentTs, status: 'error', text: run.error});
        }
        changed = true;
      }
    }

    if(changed) {
      saveStore();
      emitStateChange();
    }
    return changed;
  }

  async function flushPendingJobForward(jobId) {
    const timer = albumTimers.get(jobId);
    if(timer) {
      clearTimeout(timer);
      albumTimers.delete(jobId);
    }

    const idx = store.pendingJobs.findIndex((j) => j.id === jobId);
    if(idx === -1) {
      return null;
    }

    const job = store.pendingJobs[idx];
    const mids = Array.from(new Set(job.collectedMids || [])).sort((a, b) => Number(a) - Number(b));
    if(mids.length === 0) {
      return null;
    }

    if(!isTelegramOnline({autoResume: false})) {
      deferredForwardJobIds.add(jobId);
      job.deferredOffline = true;
      if(!job.offlinePausedAt) {
        job.offlinePausedAt = now();
      }
      const run = findRun(job.runId);
      recordProgress(job, run, {
        at:               now(),
        status:           'info',
        text:             'Offline — deferring forward until Telegram reconnects',
        updateLastStatus: true
      });
      saveStore();
      emitStateChange();
      return {jobId, forwarded: false, deferred: true, reason: 'offline'};
    }

    deferredForwardJobIds.delete(jobId);
    if(job.deferredOffline) {
      delete job.deferredOffline;
    }
    job.status = 'forwarding';
    const rule = findRule(job.ruleId);
    const run = findRun(job.runId);
    const itemLabel = mids.length === 1 ? '1 item' : `${mids.length} items`;
    const destCount = Array.isArray(job.targetPeerIds) ? job.targetPeerIds.length : 0;
    const destLabel = destCount === 1 ? '1 destination' : `${destCount} destinations`;
    recordProgress(job, run, {
      at:               now(),
      status:           'live',
      text:             `Forwarding ${itemLabel} to ${destLabel}...`,
      updateLastStatus: true
    });
    emitStateChange();

    try {
      if(!Array.isArray(job.targetPeerIds) || job.targetPeerIds.length === 0) {
        throw new Error('No target chats/channels configured for forwarding');
      }

      const forwardResult = await requestTelegramRuntime('forward', {
        fromPeerId:    job.botPeerId,
        targetPeerIds: job.targetPeerIds,
        mids,
        dropAuthor:    Boolean(job.dropAuthor)
      });

      const currentIdx = store.pendingJobs.findIndex((j) => j.id === jobId);
      if(currentIdx !== -1) {
        store.pendingJobs.splice(currentIdx, 1);
      }

      const finishTs = now();
      const deliveries = buildDeliveriesFromForwardResult(job.targetPeerIds, job.targetPeers, forwardResult);
      const sentCount = deliveries.filter((d) => d.status === 'sent').length;
      const failedDeliveries = deliveries.filter((d) => d.status === 'failed');

      if(run) {
        run.deliveries = deliveries;
        run.finishedAt = finishTs;
        run.steps.push({
          type:          'telegram.forwardedReply',
          fromPeerId:    job.botPeerId,
          targetPeerIds: [...job.targetPeerIds],
          mids,
          dropAuthor:    Boolean(job.dropAuthor),
          deliveries:    cloneDeliveries(deliveries)
        });
      }

      if(failedDeliveries.length === 0 && sentCount > 0) {
        if(rule) {
          rule.stats.succeeded += 1;
          rule.stats.lastRunAt = finishTs;
        }
        if(run) {
          run.status = 'succeeded';
          run.error = null;
          appendTimelineEntry(run, {
            at:     finishTs,
            status: 'done',
            text:   `Forwarded ${itemLabel} to ${sentCount} ${sentCount === 1 ? 'destination' : 'destinations'}`
          });
        }
        saveStore();
        emitStateChange();
        return {jobId, forwarded: true, mids, targetPeerIds: job.targetPeerIds, deliveries, forwardResult};
      }

      const failureSummary = failedDeliveries
        .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
        .join('; ');

      if(sentCount > 0) {
        if(rule) {
          rule.stats.failed += 1;
          rule.stats.lastRunAt = finishTs;
        }
        if(run) {
          run.status = 'partial';
          run.error = failureSummary;
          appendTimelineEntry(run, {
            at:     finishTs,
            status: 'warn',
            text:   `Forwarded to ${sentCount}/${deliveries.length} destinations (${failedDeliveries.length} failed)`
          });
        }
        saveStore();
        emitStateChange();
        return {
          jobId,
          forwarded:     true,
          partial:       true,
          mids,
          targetPeerIds: job.targetPeerIds,
          deliveries,
          error:         failureSummary,
          forwardResult
        };
      }

      // All destinations failed -> release dedupe seenKey so item can be retried
      clearSeenKey(job.seenKey || run?.seenKey);
      if(rule) {
        rule.stats.failed += 1;
        rule.stats.lastRunAt = finishTs;
      }
      if(run) {
        run.status = 'failed';
        run.error = failureSummary || 'Failed to forward reply';
        appendTimelineEntry(run, {
          at:     finishTs,
          status: 'error',
          text:   run.error
        });
      }
      saveStore();
      emitStateChange();
      return {
        jobId,
        forwarded:  false,
        deliveries,
        error:      failureSummary || 'Failed to forward reply',
        forwardResult
      };
    } catch(error) {
      const currentIdx = store.pendingJobs.findIndex((j) => j.id === jobId);
      if(currentIdx !== -1) {
        store.pendingJobs.splice(currentIdx, 1);
      }
      const finishTs = now();
      const errMsg = error?.message || 'Failed to forward reply';
      clearSeenKey(job.seenKey || run?.seenKey);
      if(rule) {
        rule.stats.failed += 1;
        rule.stats.lastRunAt = finishTs;
      }
      if(run) {
        run.status = 'failed';
        run.error = errMsg;
        run.finishedAt = finishTs;
        run.deliveries = (job.targetPeerIds || []).map((peerId) => ({
          peerId,
          title:  resolveTargetPeerTitle(peerId, job.targetPeers),
          status: 'failed',
          error:  errMsg
        }));
        appendTimelineEntry(run, {
          at:     finishTs,
          status: 'error',
          text:   errMsg
        });
      }
      saveStore();
      emitStateChange();
      return {jobId, forwarded: false, error: errMsg};
    }
  }

  async function handleTelegramIncoming(rawMsg) {
    if(isDestroyed() || !rawMsg || typeof rawMsg !== 'object') {
      return {matchedJobs: 0, triggeredRuns: 0};
    }
    if(!store.masterEnabled) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }
    if(rawMsg.isOutgoing || rawMsg.isService) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }

    const peerId = normalizePeerId(rawMsg.peerId);
    const mid = rawMsg.mid ?? rawMsg.id;
    if(peerId === null || mid === null || mid === undefined) {
      return {matchedJobs: 0, triggeredRuns: 0};
    }

    pruneExpiredPendingJobs();

    const groupedId = rawMsg.groupedId ? String(rawMsg.groupedId) : null;
    const hasMedia = Boolean(rawMsg.hasMedia);
    const isEdit = Boolean(rawMsg.isEdit);
    const replyToMsgId = rawMsg.replyToMsgId ?? null;
    let matchedJobs = 0;

    // 1. Match active pending reply jobs (album continuation -> exact replyToMsgId / liveStatusMid -> FIFO)
    const botJobs = store.pendingJobs.filter((job) => String(job.botPeerId) === String(peerId));
    if(botJobs.length > 0) {
      let targetJob = null;

      if(groupedId) {
        targetJob = botJobs.find((job) => job.status === 'collecting_album' && job.collectingGroupedId === groupedId) || null;
      }

      if(targetJob) {
        if(!targetJob.collectedMids.includes(mid)) {
          targetJob.collectedMids.push(mid);
        }
        const run = findRun(targetJob.runId);
        const count = targetJob.collectedMids.length;
        recordProgress(targetJob, run, {
          at:               now(),
          status:           'live',
          text:             `Media received — collecting album (${count} ${count === 1 ? 'item' : 'items'})...`,
          msgId:            groupedId,
          updateLastStatus: true
        });
        const existingTimer = albumTimers.get(targetJob.id);
        if(existingTimer) {
          clearTimeout(existingTimer);
        }
        albumTimers.set(targetJob.id, setTimeout(() => {
          void flushPendingJobForward(targetJob.id);
        }, albumDebounceMs));
        matchedJobs += 1;
        saveStore();
        emitStateChange();
      } else {
        const waitingJobs = botJobs.filter((job) => job.status === 'waiting');
        const waitingCandidates = waitingJobs.filter((job) => {
          if(job.mediaOnly && !hasMedia) {
            return false;
          }
          if(isEdit && !hasMedia) {
            return false;
          }
          return true;
        });

        const pickMatchingWaitingJob = (candidates) => {
          if(candidates.length === 0) {
            return null;
          }
          if(replyToMsgId !== null && replyToMsgId !== undefined) {
            const byReply = candidates.find(
              (job) => job.sentMid !== null && job.sentMid !== undefined && String(job.sentMid) === String(replyToMsgId)
            );
            if(byReply) {
              return byReply;
            }
          }
          const byStatusMid = candidates.find(
            (job) => job.liveStatusMid !== null && job.liveStatusMid !== undefined && String(job.liveStatusMid) === String(mid)
          );
          if(byStatusMid) {
            return byStatusMid;
          }
          return candidates.find((job) => {
            if(job.sentMid !== null && job.sentMid !== undefined && Number.isFinite(Number(mid)) && Number.isFinite(Number(job.sentMid))) {
              return Number(mid) > Number(job.sentMid);
            }
            return true;
          }) || candidates[0];
        };

        if(waitingCandidates.length > 0) {
          targetJob = pickMatchingWaitingJob(waitingCandidates);

          if(targetJob) {
            matchedJobs += 1;
            targetJob.collectedMids = [mid];
            if(groupedId) {
              targetJob.status = 'collecting_album';
              targetJob.collectingGroupedId = groupedId;
              const run = findRun(targetJob.runId);
              recordProgress(targetJob, run, {
                at:               now(),
                status:           'live',
                text:             'Media received — collecting album...',
                msgId:            groupedId,
                updateLastStatus: true
              });
              saveStore();
              emitStateChange();
              albumTimers.set(targetJob.id, setTimeout(() => {
                void flushPendingJobForward(targetJob.id);
              }, albumDebounceMs));
            } else {
              await flushPendingJobForward(targetJob.id);
            }
          }
        } else if(waitingJobs.length > 0 && !hasMedia) {
          // Live status progress update from watched chat (non-media text or edited status message)
          const statusText = sanitizeStatusText(rawMsg.text);
          if(statusText) {
            const statusJob = pickMatchingWaitingJob(waitingJobs);
            if(statusJob) {
              const statusTs = now();
              statusJob.liveStatusMid = mid;
              const run = findRun(statusJob.runId);
              recordProgress(statusJob, run, {
                at:               statusTs,
                status:           'live',
                text:             statusText,
                msgId:            mid,
                updateLastStatus: true
              });
              saveStore();
              emitStateChange();
            }
          }
        }
      }
    }

    // Edits only update live chat progress or fulfill waiting jobs — never re-trigger telegram.incoming rules
    if(isEdit) {
      return {matchedJobs, triggeredRuns: 0};
    }

    // 2. Match telegram.incoming automation rules (with album debounce for grouped messages)
    const hasIncomingRulesForPeer = store.rules.some((rule) => {
      if(!rule.enabled || rule.trigger?.type !== 'telegram.incoming') {
        return false;
      }
      if(rule.trigger.sourcePeerId !== null && rule.trigger.sourcePeerId !== undefined && rule.trigger.sourcePeerId !== '') {
        return String(rule.trigger.sourcePeerId) === String(peerId);
      }
      return true;
    });

    if(!hasIncomingRulesForPeer) {
      return {matchedJobs, triggeredRuns: 0};
    }

    const baseEvent = {
      type:      'telegram.incoming',
      itemKey:   `tg:${peerId}:${groupedId || mid}`,
      peerId,
      mid,
      mids:      [mid],
      groupedId,
      text:      typeof rawMsg.text === 'string' ? rawMsg.text : '',
      url:       typeof rawMsg.url === 'string' && rawMsg.url ? rawMsg.url : (extractUrlsFromText(rawMsg.text)[0] || ''),
      title:     typeof rawMsg.peerTitle === 'string' ? rawMsg.peerTitle : '',
      author:    typeof rawMsg.author === 'string' ? rawMsg.author : (typeof rawMsg.peerTitle === 'string' ? rawMsg.peerTitle : ''),
      hasMedia,
      mediaType: typeof rawMsg.mediaType === 'string' ? rawMsg.mediaType : (hasMedia ? 'media' : 'text'),
      source:    'telegram',
      timestamp: now()
    };

    if(groupedId) {
      const bucketKey = `${peerId}:${groupedId}`;
      const existing = incomingAlbumBuckets.get(bucketKey);
      if(existing) {
        clearTimeout(existing.timer);
        if(!existing.event.mids.includes(mid)) {
          existing.event.mids.push(mid);
        }
        if(!existing.event.text && baseEvent.text) {
          existing.event.text = baseEvent.text;
        }
        if(!existing.event.url && baseEvent.url) {
          existing.event.url = baseEvent.url;
        }
        existing.event.hasMedia = existing.event.hasMedia || baseEvent.hasMedia;
        existing.timer = setTimeout(() => {
          incomingAlbumBuckets.delete(bucketKey);
          void handleEvent(existing.event);
        }, albumDebounceMs);
      } else {
        const bucket = {
          event: baseEvent,
          timer: setTimeout(() => {
            incomingAlbumBuckets.delete(bucketKey);
            void handleEvent(baseEvent);
          }, albumDebounceMs)
        };
        incomingAlbumBuckets.set(bucketKey, bucket);
      }
      return {matchedJobs, triggeredRuns: 0, debouncedAlbum: true};
    }

    const runs = await handleEvent(baseEvent);
    return {matchedJobs, triggeredRuns: runs.length};
  }

  function cancelPendingJob(jobId) {
    const idx = store.pendingJobs.findIndex((j) => j.id === jobId);
    if(idx === -1) {
      return {cancelledId: null, state: getState()};
    }
    const [job] = store.pendingJobs.splice(idx, 1);
    deferredForwardJobIds.delete(jobId);
    const timer = albumTimers.get(jobId);
    if(timer) {
      clearTimeout(timer);
      albumTimers.delete(jobId);
    }
    const cancelTs = now();
    const run = findRun(job.runId);
    clearSeenKey(job.seenKey || run?.seenKey);
    if(run && (run.status === 'waiting_reply' || run.status === 'running')) {
      run.status = 'cancelled';
      run.finishedAt = cancelTs;
      appendTimelineEntry(run, {
        at:     cancelTs,
        status: 'info',
        text:   'Cancelled by user'
      });
    }
    saveStore();
    emitStateChange();
    return {cancelledId: jobId, state: getState()};
  }

  return {
    cancelPendingJob,
    flushPendingJobForward,
    getDeferredForwardJobIds,
    handleTelegramIncoming,
    isTelegramOnline,
    pruneExpiredPendingJobs,
    resumeDeferredForwards,
    setTelegramOnline
  };
}

module.exports = {
  createPendingJobHandlers
};
