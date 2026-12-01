// Zeichenfeld: Wann wird eine Finger-Berührung ignoriert (Handballen-Schutz) und wann nicht?
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { touchBlocked, markPenSeen, isFingerAllowed, setFingerAllowed } from '../js/editor.js';

test('Finger: ohne Stift erlaubt · nach Stift-Benutzung ignoriert · mit Schalter „Finger“ wieder erlaubt', () => {
  assert.equal(touchBlocked('touch'), false, 'Gerät ohne Apple Pencil: Finger zeichnet');
  markPenSeen();
  assert.equal(touchBlocked('touch'), true, 'Stift wurde benutzt: Finger (Handballen) wird ignoriert');
  assert.equal(touchBlocked('pen'), false);
  assert.equal(touchBlocked('mouse'), false);
  assert.equal(isFingerAllowed(), false);
  setFingerAllowed(true);
  assert.equal(isFingerAllowed(), true);
  assert.equal(touchBlocked('touch'), false, 'Schalter an: Finger zeichnet wieder');
  setFingerAllowed(false);
  assert.equal(touchBlocked('touch'), true);
});
