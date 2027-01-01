#!/usr/bin/env node

import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {ROOT} from './api-registry/extractor.mjs';
import {measureCoverage} from './ui-coverage/coverage.mjs';
import {formatCoverage} from './ui-coverage/format.mjs';

const providers = readdirSync(join(ROOT, 'src/backends')).filter((name) => name !== 'shared');
const {values} = parseArgs({options: {
  provider: {type: 'string', multiple: true, default: providers},
  json: {type: 'boolean', default: false},
  help: {type: 'boolean', default: false}
}});

if(values.help) {
  console.log(`Report how much of a backend the interface uses.

  --provider NAME  One of: ${providers.join(', ')}. Repeat it for several; all by default.
  --json           Print every method with its status, call sites and path from the interface.`);
} else {
  const reports = await Promise.all(values.provider.map(measureCoverage));
  console.log(values.json ? JSON.stringify(reports, null, 2) : reports.map(formatCoverage).join('\n\n'));
}
