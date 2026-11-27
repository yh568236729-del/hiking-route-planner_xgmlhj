import assert from 'node:assert/strict';
import { validateGuide } from './content-check.mjs';
const point = [114.35, 22.4];
const source = { id: 'official', title: 'self-test fixture, not delivered route data', url: 'https://www.afcd.gov.hk/', checkedAt: '2026-11-27' };
const d = {
  meta: { partySize: 3, startTime: '11:00', hikeDays: 2, campingNights: 2, returnDay: 3, checkedAt: '2026-11-27' }, sources: [source],
  routes: ['mc_1', 'mc_2'].map((id, i) => ({ id, officialKm: i ? 13.5 : 10.6, measuredKm: i ? 14.3 : 10.1, sourceId: 'official', geometry: { type: 'LineString', coordinates: Array.from({ length: 100 }, () => point) } })),
  pois: ['start', 'finish', 'camp', 'toilet', 'water', 'shop', 'exit'].map(category => ({ id: category, category, coordinates: point, name: 'checker fixture', note: 'not final data', precision: 'fixture', sourceIds: ['official'] })),
  nights: [1, 2].map(night => ({ night, campId: 'camp', officialUrl: 'https://www.afcd.gov.hk/', legalNote: 'fixture', waterPlan: 'fixture', backup: 'fixture', boundaryNote: 'fixture', capacityNote: 'fixture' })),
  days: [{ sectionIds: ['mc_1'] }, { sectionIds: ['mc_2'] }, { sectionIds: [] }],
  connectors: ['camp-access', 'exit'].map(role => ({ role, measuredKm: 0.2, sourceId: 'official', geometry: { coordinates: [point, point, point] } })),
  alerts: [{ text: 'M021 construction' }, { text: '季节性溪流' }]
};
assert.equal(validateGuide(d).routes, 2);
const broken = structuredClone(d); delete broken.nights[0].officialUrl;
assert.throws(() => validateGuide(broken));
const short = structuredClone(d); short.routes[0].geometry.coordinates = [point, point];
assert.throws(() => validateGuide(short));
console.log('SELFTEST PASS: valid fixture accepted; missing official camp source rejected; fake short geometry rejected. Fixtures are not delivered map data.');
