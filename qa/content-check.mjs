import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

export function validateGuide(d, official) {
  assert.equal(d.meta.partySize, 3, 'partySize must be 3');
  assert.equal(d.meta.startTime, '11:00', 'startTime must be 11:00');
  assert.equal(d.meta.hikeDays, 2);
  assert.equal(d.meta.campingNights, 2);
  assert.equal(d.meta.returnDay, 3);
  assert.match(d.meta.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(d.routes.length, 2, 'exactly two full sections');
  assert.equal(d.routes.reduce((s, r) => s + r.officialKm, 0), 24.1);
  const sources = new Map(d.sources.map(s => [s.id, s]));
  for (const s of sources.values()) {
    assert.ok(s.title && /^https:\/\//.test(s.url) && s.checkedAt, `invalid source ${s.id}`);
  }
  const validPoint = p => Array.isArray(p) && p.length >= 2 && p.every(Number.isFinite) && p[0] > 114.2 && p[0] < 114.5 && p[1] > 22.3 && p[1] < 22.5;
  for (const r of d.routes) {
    assert.ok(['mc_1', 'mc_2'].includes(r.id));
    assert.equal(r.geometry.type, 'LineString');
    assert.ok(r.geometry.coordinates.length >= 100, `${r.id} insufficient real geometry`);
    assert.ok(r.geometry.coordinates.every(validPoint));
    assert.ok(sources.has(r.sourceId));
    assert.ok(r.measuredKm > 8 && r.measuredKm < 18);
    if (official) {
      const original = official.features.find(f => f.properties.TRAIL_ID === r.id).geometry.coordinates;
      assert.deepEqual(r.geometry.coordinates, r.id === 'mc_2' ? [...original].reverse() : original, 'official geometry must not be fabricated or shortened');
    }
  }
  const ids = new Set();
  for (const p of d.pois) {
    assert.ok(!ids.has(p.id), `duplicate POI ${p.id}`); ids.add(p.id);
    assert.ok(validPoint(p.coordinates), `invalid coordinates ${p.id}`);
    assert.ok(p.name && p.category && p.note && p.precision && p.sourceIds.length);
    assert.ok(p.sourceIds.every(id => sources.has(id)), `missing POI source ${p.id}`);
  }
  for (const category of ['start', 'finish', 'camp', 'toilet', 'water', 'shop', 'exit']) {
    assert.ok(d.pois.some(p => p.category === category), `category missing: ${category}`);
  }
  assert.equal(d.nights.length, 2);
  for (const n of d.nights) {
    assert.ok(d.pois.some(p => p.id === n.campId && p.category === 'camp'));
    assert.match(new URL(n.officialUrl).hostname, /(^|\.)afcd\.gov\.hk$/i, 'selected camp requires official source');
    assert.ok(n.legalNote && n.waterPlan && n.backup && n.boundaryNote && n.capacityNote, 'camp planning incomplete');
  }
  assert.equal(d.days.length, 3);
  assert.deepEqual(d.days.slice(0, 2).flatMap(day => day.sectionIds), ['mc_1', 'mc_2'], 'complete both sections on first two days');
  assert.equal(d.days[2].sectionIds.length, 0, 'day 3 is departure only');
  for (const c of d.connectors) {
    assert.ok(c.geometry.coordinates.length >= 3 && c.geometry.coordinates.every(validPoint));
    assert.ok(sources.has(c.sourceId) && c.measuredKm > 0 && c.role, `connector evidence missing ${c.id}`);
  }
  assert.ok(d.connectors.some(c => c.role === 'camp-access'));
  assert.ok(d.connectors.some(c => c.role === 'exit'));
  assert.ok(d.alerts.some(a => /M021/.test(a.text)), 'construction diversion must be visible');
  assert.ok(d.alerts.some(a => /季节|溪流|溪涧/.test(a.text)), 'water limitation missing');
  return { routes: d.routes.length, points: d.routes.reduce((s, r) => s + r.geometry.coordinates.length, 0), pois: d.pois.length, camps: d.nights.length, sources: sources.size };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] || 'public/data/guide.json';
  const d = JSON.parse(await readFile(file, 'utf8'));
  const official = JSON.parse(await readFile('research/official-trails.geojson', 'utf8'));
  console.log('CONTENT PASS', JSON.stringify(validateGuide(d, official)));
}
