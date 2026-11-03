import { describe, expect, it } from 'vitest';
import { MAIN_PORT, portOf, zoneOf } from './port.mjs';

const zones = { lot: { port: 4411 }, core: { port: 4401 } };

describe('qa/port: порт по worktree (60 §60.18)', () => {
  it('зона — из пути .wt/<zone>/site', () => {
    expect(zoneOf('/r/realty-site/.wt/lot/site/scripts/qa/port.mjs')).toBe('lot');
    expect(zoneOf('/r/realty-site/site/scripts/qa/port.mjs')).toBeNull();
  });
  it('main — 4400, зона — свой порт, dev — порт − 100', () => {
    expect(portOf({ env: {}, path: '/r/realty-site/site/x', zones })).toBe(MAIN_PORT);
    expect(portOf({ env: {}, path: '/r/realty-site/.wt/lot/site/x', zones })).toBe(4411);
    expect(portOf({ env: {}, path: '/r/realty-site/.wt/lot/site/x', zones, dev: true })).toBe(4311);
    expect(portOf({ env: {}, path: '/r/realty-site/site/x', zones, dev: true })).toBe(4300);
  });
  it('PORT и DEV_PORT в env важнее', () => {
    expect(portOf({ env: { PORT: '4397' }, path: '/r/realty-site/.wt/lot/site/x', zones })).toBe(4397);
    expect(portOf({ env: { DEV_PORT: '4393' }, dev: true, zones })).toBe(4393);
  });
  it('неизвестная зона — порт main', () => {
    expect(portOf({ env: {}, path: '/r/realty-site/.wt/tmp/site/x', zones })).toBe(MAIN_PORT);
  });
});
