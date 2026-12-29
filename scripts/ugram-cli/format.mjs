export function parseArgs(argv = [], {booleanFlags = [], valueFlags = []} = {}) {
  const boolSet = new Set(booleanFlags);
  const valSet = new Set(valueFlags);
  const flags = {};
  const positional = [];

  for(let i = 0; i < argv.length; ++i) {
    const arg = argv[i];
    if(arg === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }

    if(arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=');
      if(eqIdx !== -1) {
        const key = arg.slice(2, eqIdx);
        const value = arg.slice(eqIdx + 1);
        if(boolSet.has(key)) {
          flags[key] = value !== 'false' && value !== '0';
        } else {
          flags[key] = value;
        }
        continue;
      }

      const key = arg.slice(2);
      if(boolSet.has(key)) {
        flags[key] = true;
        continue;
      }
      if(valSet.has(key)) {
        const next = argv[i + 1];
        if(next === undefined) {
          throw new Error(`--${key} requires a value`);
        }
        flags[key] = next;
        ++i;
        continue;
      }
      // Treat unknown --flag as boolean unless explicitly followed by a value in valSet
      flags[key] = true;
      continue;
    }

    if(arg === '-h') {
      flags.help = true;
      continue;
    }
    if(arg === '-j') {
      flags.json = true;
      continue;
    }

    positional.push(arg);
  }

  return {flags, positional};
}

export function parsePositiveInt(raw, flagName, fallback) {
  if(raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  const value = Number.parseInt(String(raw), 10);
  if(!Number.isInteger(value) || value < 1) {
    throw new Error(`${flagName} must be a positive integer`);
  }
  return value;
}

export function parseNonNegativeInt(raw, flagName, fallback) {
  if(raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  const value = Number.parseInt(String(raw), 10);
  if(!Number.isInteger(value) || value < 0) {
    throw new Error(`${flagName} must be a non-negative integer`);
  }
  return value;
}

export function parseMidList(raw, label = 'mids') {
  const parts = String(raw || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if(!parts.length) {
    throw new Error(`${label} requires at least one message ID`);
  }
  const mids = parts.map((part) => {
    const num = Number(part);
    if(!Number.isFinite(num) || !Number.isInteger(num)) {
      throw new Error(`Invalid message ID in ${label}: ${part}`);
    }
    return num;
  });
  return Array.from(new Set(mids));
}

export function truncateText(text, maxLen = 100) {
  const single = String(text ?? '').replace(/\s+/g, ' ').trim();
  if(single.length <= maxLen) {
    return single;
  }
  return `${single.slice(0, Math.max(1, maxLen - 1))}…`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if(n < 1024) return `${n} B`;
  if(n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if(n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatTimestamp(epochSecondsOrMs) {
  const n = Number(epochSecondsOrMs);
  if(!Number.isFinite(n) || n <= 0) {
    return '';
  }
  const ms = n < 1e12 ? n * 1000 : n;
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
}

export function formatTable(rows, columns) {
  if(!Array.isArray(rows) || !rows.length) {
    return '(empty)';
  }
  const headers = columns.map((col) => col.label);
  const grid = rows.map((row) => columns.map((col) => String(col.get(row) ?? '')));
  const widths = columns.map((col, idx) => {
    let max = headers[idx].length;
    for(const line of grid) {
      if(line[idx].length > max) {
        max = line[idx].length;
      }
    }
    return col.maxWidth ? Math.min(max, col.maxWidth) : max;
  });

  const renderRow = (cells) => cells.map((cell, idx) => {
    const trimmed = cell.length > widths[idx]
      ? `${cell.slice(0, Math.max(1, widths[idx] - 1))}…`
      : cell;
    return trimmed.padEnd(widths[idx]);
  }).join('  ').trimEnd();

  const divider = widths.map((w) => '-'.repeat(w)).join('  ');
  return [renderRow(headers), divider, ...grid.map(renderRow)].join('\n');
}

export function writeOutput(data, {json = false, human = null, stdout = process.stdout} = {}) {
  if(json) {
    stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  if(typeof human === 'function') {
    const text = human(data);
    if(text !== null && text !== undefined && text !== '') {
      stdout.write(`${text}\n`);
    }
    return;
  }
  if(typeof data === 'string') {
    if(data !== '') {
      stdout.write(`${data}\n`);
    }
    return;
  }
  if(data !== null && data !== undefined) {
    stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  }
}
