export const STATUS_LABELS = {
  succeeded: 'Succeeded',
  partial: 'Partial',
  waiting_reply: 'Waiting reply',
  running: 'Running',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
  failed: 'Failed'
};

export const STATUS_TONES = {
  succeeded: 'success',
  partial: 'warn',
  waiting_reply: 'warn',
  running: 'warn',
  cancelled: 'neutral',
  failed: 'danger',
  skipped: 'neutral'
};

export function timelineGlyph(status) {
  if(status === 'done') return '✓';
  if(status === 'live') return '●';
  if(status === 'waiting') return '◷';
  if(status === 'warn') return '!';
  if(status === 'error') return '✕';
  return '•';
}

export function deliveryGlyph(status) {
  if(status === 'sent') return '✓';
  if(status === 'failed') return '✕';
  return '◷';
}

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || 'Done';
}

export function statusTone(status) {
  return STATUS_TONES[status] || 'neutral';
}

export function formatPendingTargets(job) {
  const count = Array.isArray(job?.targetPeerIds) ? job.targetPeerIds.length : 0;
  if(count === 0) return '';
  if(count === 1) {
    return job.targetPeers?.[0]?.title || '1 destination';
  }
  return `${count} destinations`;
}

export function getPendingTimeline(job) {
  const entries = Array.isArray(job?.timeline) && job.timeline.length > 0
    ? job.timeline.map((e) => ({...e}))
    : [{
      at: job?.createdAt || null,
      status: 'done',
      text: `Sent to ${job?.botPeerTitle || `Chat ${job?.botPeerId}`}`
    }];

  if(job?.status === 'waiting' || !job?.status) {
    entries.push({
      at: job?.lastStatusAt || job?.createdAt || null,
      status: 'waiting',
      text: job?.mediaOnly !== false ? 'Waiting for media reply…' : 'Waiting for reply…'
    });
  }
  return entries;
}

export function getJobDeliveries(job) {
  if(Array.isArray(job?.deliveries) && job.deliveries.length > 0) {
    return job.deliveries;
  }
  if(Array.isArray(job?.targetPeers) && job.targetPeers.length > 0) {
    return job.targetPeers.map((p) => ({
      peerId: p.peerId,
      title: p.title || `Chat ${p.peerId}`,
      status: 'pending',
      error: null
    }));
  }
  if(Array.isArray(job?.targetPeerIds) && job.targetPeerIds.length > 0) {
    return job.targetPeerIds.map((peerId) => ({
      peerId,
      title: `Chat ${peerId}`,
      status: 'pending',
      error: null
    }));
  }
  return [];
}

export function getRunTimeline(run, linkedJob, triggerLabel) {
  if(linkedJob) {
    return getPendingTimeline(linkedJob);
  }
  if(Array.isArray(run?.timeline) && run.timeline.length > 0) {
    return run.timeline;
  }
  const fallback = [];
  if(run?.triggerType) {
    fallback.push({
      at: run.startedAt || null,
      status: 'done',
      text: `Triggered from ${triggerLabel(run.triggerType)}`
    });
  }
  if(run?.status === 'waiting_reply') {
    fallback.push({
      at: run.lastStatusAt || run.startedAt || null,
      status: 'waiting',
      text: 'Waiting for chat reply…'
    });
  } else if(run?.status === 'succeeded') {
    fallback.push({
      at: run.finishedAt || run.startedAt || null,
      status: 'done',
      text: 'Completed successfully'
    });
  } else if(run?.error) {
    fallback.push({
      at: run.finishedAt || run.startedAt || null,
      status: run.status === 'partial' ? 'warn' : 'error',
      text: run.error
    });
  }
  return fallback;
}

export function getRunDeliveries(run, linkedJob) {
  if(linkedJob) {
    return getJobDeliveries(linkedJob);
  }
  if(Array.isArray(run?.deliveries) && run.deliveries.length > 0) {
    return run.deliveries;
  }
  return [];
}

export function getRunChatTarget(run, linkedJob) {
  if(linkedJob && linkedJob.botPeerId !== null && linkedJob.botPeerId !== undefined) {
    return {peerId: linkedJob.botPeerId, msgId: linkedJob.sentMid ?? null};
  }
  if(run?.botPeerId !== null && run?.botPeerId !== undefined) {
    return {peerId: run.botPeerId, msgId: run.sentMid ?? null};
  }
  if(Array.isArray(run?.steps)) {
    for(const step of run.steps) {
      if(step?.botPeerId !== null && step?.botPeerId !== undefined) {
        return {peerId: step.botPeerId, msgId: step.sentMid ?? null};
      }
      if(step?.peerId !== null && step?.peerId !== undefined) {
        return {peerId: step.peerId, msgId: step.sentMid ?? null};
      }
      if(step?.fromPeerId !== null && step?.fromPeerId !== undefined) {
        return {peerId: step.fromPeerId, msgId: Array.isArray(step.mids) ? (step.mids[0] ?? null) : null};
      }
    }
  }
  return null;
}
