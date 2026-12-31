import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {BACKEND_CONTRACT, BACKEND_EVENTS} from '@backend';
import * as neutralConstants from '@backend/constants';
import {UI_EVENTS} from '@/ui/uiEvents';
import {isUiBoundaryPath} from '../../scripts/check-backend-boundary.mjs';
import {listProductionFiles, relativePosix, ROOT} from '../../scripts/api-registry/extractor.mjs';

const MAP_PATH = join(ROOT, 'scripts', 'backend-migration-map.json');
const migrationMap = JSON.parse(readFileSync(MAP_PATH, 'utf8'));

const PLUMBING_BASE_MEMBERS = new Set([
  'addEventListener',
  'invoke',
  'invokeVoid',
  'mirrors',
  'pushSingleManager',
  'serviceMessagePort'
]);

const ROOTSCOPE_EVENT_METHODS = new Set([
  'addEventListener',
  'addMultipleEventsListeners',
  'dispatchEvent',
  'dispatchEventSingle',
  'removeEventListener'
]);

function hasContractTarget(target) {
  const parts = target.split('.');
  if(parts.length !== 3 || parts[0] !== 'backend') {
    return false;
  }
  const [, domain, method] = parts;
  const contract = BACKEND_CONTRACT[domain];
  if(!contract) {
    return false;
  }
  return contract.methods.includes(method) || Boolean(contract.peeks?.includes(method));
}

describe('scripts/backend-migration-map.json completeness and validity', () => {
  it('validates that every mapped target exists in backend contracts, events, uiEvents, or constants', () => {
    for(const [member, entry] of Object.entries(migrationMap.apiManagerProxyMembers)) {
      expect(hasContractTarget(entry.target), `invalid target for apiManagerProxy.${member}: ${entry.target}`).toBe(true);
    }
    for(const [key, entry] of Object.entries(migrationMap.apiManagerProxyPlumbing)) {
      expect(hasContractTarget(entry.target), `invalid target for plumbing ${key}: ${entry.target}`).toBe(true);
    }
    for(const [prop, entry] of Object.entries(migrationMap.rootScopeProperties)) {
      expect(hasContractTarget(entry.target), `invalid target for rootScope.${prop}: ${entry.target}`).toBe(true);
    }
    for(const [rawName, entry] of Object.entries(migrationMap.rootScopeEvents)) {
      if(entry.bus === 'backend') {
        expect(BACKEND_EVENTS[entry.eventKey], `missing BACKEND_EVENTS.${entry.eventKey} for ${rawName}`).toBe(entry.event);
      } else if(entry.bus === 'ui') {
        expect(UI_EVENTS[entry.eventKey], `missing UI_EVENTS.${entry.eventKey} for ${rawName}`).toBe(entry.event);
      } else {
        throw new Error(`Unexpected bus "${entry.bus}" for event ${rawName}`);
      }
    }
    const providerKeys = new Set(neutralConstants.BACKEND_PROVIDER_CONSTANT_KEYS);
    for(const [name, entry] of Object.entries(migrationMap.constants)) {
      if(entry.kind === 'neutral') {
        expect(Object.prototype.hasOwnProperty.call(neutralConstants, entry.exportName), `missing neutral constant ${name}`).toBe(true);
      } else if(entry.kind === 'provider') {
        const key = entry.target.replace(/^backend\.constants\./, '');
        expect(providerKeys.has(key), `missing provider constant key ${key} for ${name}`).toBe(true);
      } else {
        throw new Error(`Unexpected constant kind "${entry.kind}" for ${name}`);
      }
    }
  });

  it('covers every apiManagerProxy member, rootScope property/event, and @appManagers/constants import in UI source', () => {
    const uiFiles = listProductionFiles(ROOT).filter((file) => isUiBoundaryPath(relativePosix(ROOT, file)));
    const unmappableSymbols = new Set(migrationMap.unmappable.map((item) => item.symbol));

    const missingProxyMembers = new Set();
    const missingRootScopeProps = new Set();
    const missingEvents = new Set();
    const missingConstants = new Set();

    for(const file of uiFiles) {
      const src = readFileSync(file, 'utf8');
      const uncommented = src.replace(/^\s*\/\/.*$/gm, '');

      for(const match of uncommented.matchAll(/\bapiManagerProxy\??\.([a-zA-Z0-9_$]+)/g)) {
        const member = match[1];
        if(PLUMBING_BASE_MEMBERS.has(member)) {
          continue;
        }
        if(!(member in migrationMap.apiManagerProxyMembers)) {
          missingProxyMembers.add(member);
        }
      }

      for(const match of uncommented.matchAll(/\brootScope\??\.([a-zA-Z0-9_$]+)/g)) {
        const prop = match[1];
        if(ROOTSCOPE_EVENT_METHODS.has(prop)) {
          continue;
        }
        if(!(prop in migrationMap.rootScopeProperties) && !unmappableSymbols.has(`rootScope.${prop}`)) {
          missingRootScopeProps.add(prop);
        }
      }

      const eventPatterns = [
        /(?:rootScope|this\.rootScope)\??\.(?:addEventListener|removeEventListener|dispatchEvent|dispatchEventSingle)\??\(\s*['"]([^'"]+)['"]/g,
        /listenerSetter\.add\((?:rootScope|this\.rootScope)\)\(\s*['"]([^'"]+)['"]/g,
        /subscribeToRootScopeEvent\(\s*['"]([^'"]+)['"]/g,
        /subscribeRootScope\(\s*['"]([^'"]+)['"]/g
      ];
      for(const pattern of eventPatterns) {
        for(const match of uncommented.matchAll(pattern)) {
          const ev = match[1];
          if(!(ev in migrationMap.rootScopeEvents)) {
            missingEvents.add(ev);
          }
        }
      }

      for(const match of uncommented.matchAll(/import\s+\{([^}]+)\}\s+from\s+['"]@appManagers\/constants['"]/g)) {
        for(const part of match[1].split(',')) {
          const name = part.trim().split(/\s+as\s+/)[0].trim();
          if(name && !(name in migrationMap.constants)) {
            missingConstants.add(name);
          }
        }
      }
    }

    expect([...missingProxyMembers]).toEqual([]);
    expect([...missingRootScopeProps]).toEqual([]);
    expect([...missingEvents]).toEqual([]);
    expect([...missingConstants]).toEqual([]);
  });

  it('documents file, line, and proposal for every unmappable entry', () => {
    for(const entry of migrationMap.unmappable) {
      expect(typeof entry.file).toBe('string');
      expect(entry.file.length).toBeGreaterThan(0);
      expect(typeof entry.line).toBe('number');
      expect(entry.line).toBeGreaterThan(0);
      expect(typeof entry.proposal).toBe('string');
      expect(entry.proposal.length).toBeGreaterThan(0);
    }
  });
});
