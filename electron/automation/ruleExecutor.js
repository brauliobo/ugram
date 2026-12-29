const {
  appendTimelineEntry,
  buildDeliveriesFromForwardResult,
  buildInitialDeliveries,
  cloneDeliveries,
  cloneTimeline,
  DEFAULT_WAIT_TIMEOUT_MS,
  formatTriggerDisplayLabel,
  MAX_SEEN_KEYS,
  normalizePeerId
} = require('./ruleNormalizer');
const {
  buildSeenKey,
  matchesAutomationFilters,
  matchesTrigger,
  pruneSeenKeys,
  renderAutomationTemplate
} = require('./filters');

function createRuleExecutor({
  store,
  shareBridge,
  clipboard,
  now,
  isDestroyed,
  nextRunId,
  nextJobId,
  pushRunLog,
  clearSeenKey,
  recordProgress,
  saveStore,
  emitStateChange,
  pruneExpiredPendingJobs,
  requestTelegramRuntime,
  showNotification,
  setLastClipboardText
}) {
  async function executeRuleForEvent(rule, event, {bypassDedupe = false, isTest = false} = {}) {
    const filterResult = matchesAutomationFilters(rule, event);
    if(!filterResult.matched) {
      rule.stats.skipped += 1;
      if(isTest) {
        const skippedRun = {
          id:          nextRunId(),
          ruleId:      rule.id,
          ruleName:    rule.name,
          triggerType: event.type,
          source:      event.source || '',
          url:         event.url || '',
          summary:     event.title || (event.text || '').slice(0, 120) || event.url || event.type,
          status:      'skipped',
          isTest:      true,
          steps:       [],
          error:       filterResult.reason,
          startedAt:   now(),
          finishedAt:  now()
        };
        pushRunLog(skippedRun);
        saveStore();
        emitStateChange();
        return skippedRun;
      }
      saveStore();
      emitStateChange();
      return null;
    }

    const seenKey = buildSeenKey(rule.id, event);
    let recordedSeenKey = null;
    if(!bypassDedupe && rule.filters.dedupe !== false && seenKey) {
      if(Object.prototype.hasOwnProperty.call(store.seenKeys, seenKey)) {
        rule.stats.skipped += 1;
        saveStore();
        emitStateChange();
        return null;
      }
      store.seenKeys[seenKey] = now();
      store.seenKeys = pruneSeenKeys(store.seenKeys, MAX_SEEN_KEYS);
      recordedSeenKey = seenKey;
    }

    const startTs = now();
    rule.stats.triggered += 1;
    rule.stats.lastRunAt = startTs;

    const runEntry = {
      id:             nextRunId(startTs),
      ruleId:         rule.id,
      ruleName:       rule.name,
      triggerType:    event.type,
      source:         event.source || '',
      url:            event.url || '',
      summary:        event.title || (event.text || '').slice(0, 120) || event.url || event.type,
      status:         'running',
      isTest:         Boolean(isTest),
      steps:          [],
      timeline:       [
        {
          at:     startTs,
          status: 'done',
          text:   `Triggered from ${formatTriggerDisplayLabel(event.type)}`
        }
      ],
      lastStatusText: null,
      lastStatusAt:   null,
      deliveries:     [],
      botPeerId:      null,
      botPeerTitle:   '',
      sentMid:        null,
      seenKey:        recordedSeenKey,
      error:          null,
      startedAt:      startTs,
      finishedAt:     null
    };
    pushRunLog(runEntry);

    let hasAsyncPendingJob = false;
    let hasPartialFailure = false;

    try {
      for(const action of rule.actions) {
        if(action.type === 'telegram.send') {
          if(action.peerId === null || action.peerId === undefined) {
            throw new Error('Telegram Send action requires a destination chat');
          }
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(!text) {
            throw new Error('Rendered message template is empty');
          }
          const sendRes = await requestTelegramRuntime('send', {
            peerId: action.peerId,
            text
          });
          const chatLabel = action.peerTitle || `Chat ${action.peerId}`;
          const sentMid = sendRes?.sentMid ?? null;
          const midSuffix = sentMid !== null && sentMid !== undefined ? ` (msg #${sentMid})` : '';
          runEntry.botPeerId = action.peerId;
          runEntry.botPeerTitle = chatLabel;
          runEntry.sentMid = sentMid;
          runEntry.deliveries.push({
            peerId: action.peerId,
            title:  chatLabel,
            status: 'sent',
            error:  null
          });
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   `Sent message to ${chatLabel}${midSuffix}`
          });
          runEntry.steps.push({
            type:   'telegram.send',
            peerId: action.peerId,
            sentMid,
            text
          });
          continue;
        }

        if(action.type === 'telegram.waitReplyAndForward') {
          if(action.botPeerId === null || action.botPeerId === undefined) {
            throw new Error('Wait-for-reply action requires a target Telegram chat');
          }
          if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
            throw new Error('Wait-for-reply action requires at least one target channel or chat');
          }
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(!text) {
            throw new Error('Rendered chat message template is empty');
          }
          const sendRes = await requestTelegramRuntime('send', {
            peerId: action.botPeerId,
            text
          });

          const createdAt = now();
          const chatLabel = action.botPeerTitle || `Chat ${action.botPeerId}`;
          const sentMid = sendRes?.sentMid ?? null;
          const midSuffix = sentMid !== null && sentMid !== undefined ? ` (msg #${sentMid})` : '';
          const initialDeliveries = buildInitialDeliveries(action.targetPeerIds, action.targetPeers);

          const job = {
            id:                  nextJobId(createdAt),
            ruleId:              rule.id,
            ruleName:            rule.name,
            runId:               runEntry.id,
            botPeerId:           action.botPeerId,
            botPeerTitle:        action.botPeerTitle || '',
            sentMid,
            sentText:            text,
            targetPeerIds:       [...action.targetPeerIds],
            targetPeers:         Array.isArray(action.targetPeers) ? action.targetPeers.map((p) => ({...p})) : [],
            mediaOnly:           action.mediaOnly !== false,
            dropAuthor:          Boolean(action.dropAuthor),
            sourceEvent:         {url: event.url || '', source: event.source || '', author: event.author || ''},
            createdAt,
            expiresAt:           createdAt + (Number(action.timeoutMs) || DEFAULT_WAIT_TIMEOUT_MS),
            status:              'waiting',
            collectingGroupedId: null,
            collectedMids:       [],
            lastStatusText:      null,
            lastStatusAt:        null,
            liveStatusMid:       null,
            seenKey:             recordedSeenKey,
            timeline:            cloneTimeline(runEntry.timeline),
            deliveries:          cloneDeliveries(initialDeliveries)
          };
          store.pendingJobs.push(job);
          hasAsyncPendingJob = true;
          runEntry.status = 'waiting_reply';
          runEntry.botPeerId = action.botPeerId;
          runEntry.botPeerTitle = chatLabel;
          runEntry.sentMid = sentMid;
          runEntry.deliveries = cloneDeliveries(initialDeliveries);
          recordProgress(job, runEntry, {
            at:               createdAt,
            status:           'done',
            text:             `Sent link to ${chatLabel}${midSuffix}`,
            updateLastStatus: false
          });
          runEntry.steps.push({
            type:          'telegram.waitReplyAndForward',
            botPeerId:     action.botPeerId,
            sentMid:       job.sentMid,
            targetPeerIds: [...action.targetPeerIds],
            jobId:         job.id
          });
          continue;
        }

        if(action.type === 'telegram.forward') {
          const fromPeerId = normalizePeerId(event.peerId);
          const mids = Array.isArray(event.mids) && event.mids.length > 0
            ? event.mids
            : (event.mid != null ? [event.mid] : []);
          if(fromPeerId === null || mids.length === 0) {
            throw new Error('Telegram Forward action requires a Telegram message trigger');
          }
          if(!Array.isArray(action.targetPeerIds) || action.targetPeerIds.length === 0) {
            throw new Error('Telegram Forward action requires at least one target chat or channel');
          }
          const itemLabel = mids.length === 1 ? '1 item' : `${mids.length} items`;
          const destLabel = action.targetPeerIds.length === 1 ? '1 destination' : `${action.targetPeerIds.length} destinations`;
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'live',
            text:   `Forwarding ${itemLabel} to ${destLabel}...`
          });
          const forwardResult = await requestTelegramRuntime('forward', {
            fromPeerId,
            targetPeerIds: action.targetPeerIds,
            mids,
            dropAuthor:    Boolean(action.dropAuthor)
          });
          const deliveries = buildDeliveriesFromForwardResult(action.targetPeerIds, action.targetPeers, forwardResult);
          const sentCount = deliveries.filter((d) => d.status === 'sent').length;
          const failedDeliveries = deliveries.filter((d) => d.status === 'failed');
          runEntry.botPeerId = fromPeerId;
          runEntry.botPeerTitle = event.title || `Chat ${fromPeerId}`;
          runEntry.sentMid = mids[0] ?? null;
          runEntry.deliveries = deliveries;
          runEntry.steps.push({
            type:          'telegram.forward',
            fromPeerId,
            targetPeerIds: [...action.targetPeerIds],
            mids,
            dropAuthor:    Boolean(action.dropAuthor),
            deliveries:    cloneDeliveries(deliveries)
          });

          if(sentCount === 0 && failedDeliveries.length > 0) {
            const failureSummary = failedDeliveries
              .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
              .join('; ');
            throw new Error(failureSummary);
          }

          if(failedDeliveries.length > 0) {
            hasPartialFailure = true;
            runEntry.error = failedDeliveries
              .map((d) => `${d.title}: ${d.error || 'Forward failed'}`)
              .join('; ');
            appendTimelineEntry(runEntry, {
              at:     now(),
              status: 'warn',
              text:   `Forwarded to ${sentCount}/${deliveries.length} destinations (${failedDeliveries.length} failed)`
            });
          } else {
            appendTimelineEntry(runEntry, {
              at:     now(),
              status: 'done',
              text:   `Forwarded ${itemLabel} to ${sentCount} ${sentCount === 1 ? 'destination' : 'destinations'}`
            });
          }
          continue;
        }

        if(action.type === 'bridge.share') {
          if(!shareBridge || typeof shareBridge.share !== 'function') {
            throw new Error('Share Bridge is not available');
          }
          const text = renderAutomationTemplate(action.template || '{{text}}\n{{url}}', event);
          await shareBridge.share({
            source:    event.source || 'external',
            target:    action.target || 'telegram',
            text,
            url:       event.url || '',
            title:     event.title || '',
            author:    event.author || '',
            switchTab: Boolean(action.switchTab)
          });
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   `Shared to ${action.target || 'telegram'}`
          });
          runEntry.steps.push({
            type:   'bridge.share',
            target: action.target || 'telegram'
          });
          continue;
        }

        if(action.type === 'clipboard.copy') {
          const text = renderAutomationTemplate(action.template || '{{url}}', event);
          if(text && clipboard && typeof clipboard.writeText === 'function') {
            setLastClipboardText(text);
            clipboard.writeText(text);
          }
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   'Copied to clipboard'
          });
          runEntry.steps.push({
            type: 'clipboard.copy',
            text
          });
          continue;
        }

        if(action.type === 'notify') {
          const body = renderAutomationTemplate(action.template || 'Automation triggered from {{source}}', event);
          showNotification(rule.name, body);
          appendTimelineEntry(runEntry, {
            at:     now(),
            status: 'done',
            text:   'Sent desktop notification'
          });
          runEntry.steps.push({
            type: 'notify',
            body
          });
        }
      }

      if(!hasAsyncPendingJob) {
        runEntry.finishedAt = now();
        if(hasPartialFailure) {
          runEntry.status = 'partial';
          rule.stats.failed += 1;
        } else {
          runEntry.status = 'succeeded';
          rule.stats.succeeded += 1;
        }
      }
    } catch(error) {
      const failTs = now();
      const errMsg = error?.message || 'Automation action failed';
      clearSeenKey(runEntry.seenKey);
      runEntry.status = 'failed';
      runEntry.error = errMsg;
      runEntry.finishedAt = failTs;
      appendTimelineEntry(runEntry, {
        at:     failTs,
        status: 'error',
        text:   errMsg
      });
      rule.stats.failed += 1;
    }

    saveStore();
    emitStateChange();
    return runEntry;
  }

  async function handleEvent(rawEvent, {ruleIdFilter = null, bypassDedupe = false, isTest = false} = {}) {
    if(isDestroyed() || !rawEvent || typeof rawEvent !== 'object' || !rawEvent.type) {
      return [];
    }

    // Re-liking / re-bookmarking after unlike / unbookmark should immediately re-trigger
    if(rawEvent.type === 'x.unlike' || rawEvent.type === 'x.unbookmark') {
      const targetTrigger = rawEvent.type === 'x.unlike' ? 'x.like' : 'x.bookmark';
      let cleared = false;
      for(const rule of store.rules) {
        if(rule.trigger?.type !== targetTrigger) {
          continue;
        }
        const key = buildSeenKey(rule.id, {url: rawEvent.url, itemKey: rawEvent.itemKey});
        if(clearSeenKey(key)) {
          cleared = true;
        }
      }
      if(cleared) {
        saveStore();
        emitStateChange();
      }
      return [];
    }

    if(!isTest && !store.masterEnabled) {
      return [];
    }

    pruneExpiredPendingJobs();

    const matchingRules = store.rules.filter((rule) => {
      if(ruleIdFilter && rule.id !== ruleIdFilter) {
        return false;
      }
      if(!isTest && !rule.enabled) {
        return false;
      }
      return matchesTrigger(rule, rawEvent);
    });

    const runs = [];
    for(const rule of matchingRules) {
      const run = await executeRuleForEvent(rule, rawEvent, {bypassDedupe, isTest});
      if(run) {
        runs.push(run);
      }
    }
    return runs;
  }

  return {
    executeRuleForEvent,
    handleEvent
  };
}

module.exports = {
  createRuleExecutor
};
