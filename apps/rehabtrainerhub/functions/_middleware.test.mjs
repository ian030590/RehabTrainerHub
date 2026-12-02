import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest, canonicalRedirectHosts } from './_middleware.js';

test('migrated games reject legacy assets before Pages can serve retained cache', () => {
  for (const gameId of ['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching', 'drawing-defense', 'asteroid-shield', 'moving-card', 'stroop', 'flanker', 'go-nogo', 'stop-signal', 'attention-network-task', 'n-back', 'number-letter', 'digit-span', 'spatial-span', 'tower-of-london', 'reaction-time', 'tic-tac-toe', 'connect4', 'hex', 'dots-and-boxes', 'lights-out', 'sliding-puzzle', 'maze', 'sudoku', 'memory-match', 'simon-says', 'whack-a-mole', 'minesweeper', 'antisaccade', 'keep-track', 'letter-memory', 'plus-minus', 'ufov', 'every-ball-response', 'tongue-catch', 'seagull-flight', 'popout-search', 'complex-search', 'conjunction-search', 'exploratory-saccade', 'brake-reaction']) {
    for (const path of ['settings.json', 'score.json', 'assets/legacy.js', 'sw.js', 'manifest.webmanifest']) {
      for (const method of ['GET', 'HEAD']) {
        let assetsRead = false;
        const response = onRequest({ request: new Request(`https://trainerhub.cc/games/${gameId}/${path}`, { method }),
          next: () => { assetsRead = true; return new Response('retained legacy asset'); } });
        assert.equal(response.status, 410, `${method}: ${gameId}/${path}`);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(assetsRead, false);
      }
    }
  }
});

test('migrated compatibility entry still reaches the static R2 link', () => {
  for (const gameId of ['hart-chart', 'driving-rehab', 'reading-training', 'gabor-patching', 'drawing-defense', 'asteroid-shield', 'moving-card', 'stroop', 'flanker', 'go-nogo', 'stop-signal', 'attention-network-task', 'n-back', 'number-letter', 'digit-span', 'spatial-span', 'tower-of-london', 'reaction-time', 'tic-tac-toe', 'connect4', 'hex', 'dots-and-boxes', 'lights-out', 'sliding-puzzle', 'maze', 'sudoku', 'memory-match', 'simon-says', 'whack-a-mole', 'minesweeper', 'antisaccade', 'keep-track', 'letter-memory', 'plus-minus', 'ufov', 'every-ball-response', 'tongue-catch', 'seagull-flight', 'popout-search', 'complex-search', 'conjunction-search', 'exploratory-saccade', 'brake-reaction']) {
    for (const path of ['', 'index.html']) {
      const expected = new Response('R2 PWA link');
      assert.equal(onRequest({ request: new Request(`https://trainerhub.cc/games/${gameId}/${path}`), next: () => expected }), expected);
    }
  }
});

test('unregistered games, previews and APIs keep their existing routing', () => {
  // Every official game is on R2 now, so an id outside the registry stands in for a game that is not.
  for (const path of ['/games/unregistered-game/settings.json', '/assets/game-previews/asteroid-shield/preview.webp', '/api/official-game-sessions']) {
    const expected = new Response('existing route');
    assert.equal(onRequest({ request: new Request('https://trainerhub.cc' + path), next: () => expected }), expected);
  }
});

test('the Hub no longer answers for the retired trainer sites', () => {
  for (const name of ['motor', 'vision', 'brain', 'mouth']) {
    for (const host of [`${name}.trainerhub.cc`, `${name}trainer.pages.dev`]) {
      assert.equal(canonicalRedirectHosts.has(host), false, host);
    }
  }
});

test('retired hosts keep canonical redirects before any asset routing', () => {
  for (const host of canonicalRedirectHosts) {
    const response = onRequest({ request: new Request(`https://${host}/games/asteroid-shield/settings.json`),
      next: () => assert.fail('redirect must not read assets') });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://trainerhub.cc/');
  }
});

test('retired public activity routes redirect before reading retained assets', () => {
  for (const [path, target] of [['/activities', '/'], ['/activities/', '/'], ['/activities/test/', '/'], ['/activity-map/', '/admin/']]) {
    const response = onRequest({ request: new Request('https://trainerhub.cc' + path), next: () => assert.fail(path) });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), 'https://trainerhub.cc' + target);
  }
});
