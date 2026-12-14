// Optional end-to-end smoke test. Run against a local npm start server only.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const base = 'http://127.0.0.1:' + (process.env.PORT || 3000) + '/';

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 }, hasTouch: true });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (!response.ok()) errors.push(response.status() + ' ' + response.url());
  });
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.location().url + ' ' + message.text());
  });
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.hits = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.lastHit = args;
      window.hits.push(this.buffer.duration);
      return start.apply(this, args);
    };
    const getMic = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.tracks = [];
    navigator.mediaDevices.getUserMedia = async options => {
      const stream = await getMic(options);
      window.tracks.push(...stream.getTracks());
      return stream;
    };
  });
  const count = selector => page.locator(selector).count();
  const pad = key => page.locator('.pad[data-key="' + key + '"]');
  const load = async (path = '') => {
    await page.goto(base + path);
    await page.waitForSelector('.pad');
  };
  await load();
  assert.equal(await count('.pad'), 25);
  assert.equal(await count('.sound'), 36);
  await page.keyboard.press('1');
  await page.waitForFunction(() => window.hits.length === 1);
  await page.click('#click');
  await page.click('#play');
  await page.waitForSelector('.ruler .current');
  await page.waitForFunction(() => window.hits.some(n => n < 0.1));
  await page.click('#play');
  const paused = await page.getAttribute('.ruler .current', 'data-step');
  await page.waitForTimeout(220);
  assert.equal(await page.getAttribute('.ruler .current', 'data-step'), paused);
  await page.click('#play');
  await page.waitForFunction(step => document.querySelector('.ruler .current')?.dataset.step !== step, paused);
  await page.click('#stop');
  assert.equal(await count('.current'), 0);
  await page.click('#click');
  await page.click('#clear');
  assert.equal(await count('.lane [aria-pressed=true]'), 0);
  await page.click('#undo');
  await page.fill('#bpm', '120');
  await page.press('#bpm', 'Enter');
  await page.selectOption('#bars', '2');
  await page.click('[data-page="1"]');
  await page.click('.lane[data-key="1"] [data-step="16"]');
  await page.click('#live');
  await page.waitForSelector('.ruler .current');
  await page.keyboard.press('w');
  await page.click('#stop');
  assert.equal(await count('.lane[data-key="W"] [aria-pressed=true]'), 1);

  const pending = page.waitForEvent('download');
  await page.click('#export');
  const download = await pending;
  const wav = await readFile(await download.path());
  assert.equal(download.suggestedFilename(), 'Bear-Beats-120bpm.wav');
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.length, 44 + 4 * 44100 * 4);
  assert(wav.subarray(44, 44100).some(value => value !== 0));
  assert(wav.subarray(44 + 44100 * 8).some(value => value !== 0));
  console.log('Passed playback, metronome, live hits, undo and non-silent two-bar WAV export');

  await page.setInputFiles('#files', { name: 'bad.wav', mimeType: 'audio/wav', buffer: Buffer.from('invalid') });
  await page.waitForSelector('#message:visible');
  assert.match(await page.textContent('#message'), /decode/);
  await page.setInputFiles('#files', { name: 'My beat.wav', mimeType: 'audio/wav', buffer: wav });
  await page.waitForSelector('#assign:visible');
  await pad('2').locator('.pad-play').click();
  assert.match(await pad('2').innerText(), /My beat/);
  await page.reload();
  await page.waitForSelector('.pad');
  assert.match(await pad('2').innerText(), /My beat/);
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.hits.includes(4));
  await page.click('#stop');
  assert.equal(await page.inputValue('#bars'), '2');
  await pad('2').locator('.edit').click();
  await page.fill('#trim-start', '1');
  await page.fill('#trim-end', '2.5');
  await page.click('#save-pad');
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.lastHit[1] === 1 && window.lastHit[2] === 1.5);
  await pad('2').locator('.edit').click();
  await page.selectOption('#pad-sound', 'kick3');
  assert.equal(await page.inputValue('#trim-start'), '0');
  await page.click('#pin');
  assert.match(await pad('2').innerText(), /Short kick/);
  assert.equal(await count('.lane[data-key="2"]'), 1);
  await page.dragAndDrop('.sound[data-id="snare6"]', '.pad[data-key="2"]');
  assert.match(await pad('2').innerText(), /Wide snare/);
  console.log('Passed invalid import, saved samples, pad editing, track creation and drag assignment');

  await page.click('#record');
  await page.waitForSelector('#finish:visible');
  await page.waitForTimeout(800);
  await page.click('#finish');
  await page.waitForSelector('#take-name:visible');
  await page.fill('#take-name', 'Test mic');
  await page.click('#listen');
  await page.click('#finish');
  await page.waitForSelector('#assign:visible');
  await page.keyboard.press('a');
  await page.waitForFunction(() => window.tracks.length && window.tracks.every(t => t.readyState === 'ended'));
  assert.match(await pad('A').innerText(), /Test mic/);
  await page.reload();
  await page.waitForSelector('.pad');
  await page.keyboard.press('a');
  await page.waitForFunction(() => window.hits.some(n => n > 0.1));
  await page.click('#record');
  await page.waitForSelector('#finish:visible');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.tracks.length && window.tracks.every(t => t.readyState === 'ended'));
  await page.evaluate(() => {
    const getMic = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = async options => {
      await new Promise(resolve => { window.grant = resolve; });
      return getMic(options);
    };
  });
  await page.click('#record');
  await page.waitForFunction(() => !!window.grant);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#recorder', { state: 'hidden' });
  await page.evaluate(() => window.grant());
  await page.waitForFunction(() => window.tracks.length === 2 && window.tracks.every(t => t.readyState === 'ended'));
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Blocked', 'NotAllowedError'); };
  });
  await page.click('#record');
  await page.waitForFunction(() => document.querySelector('#rec-status').textContent.includes('denied'));
  await page.keyboard.press('Escape');
  console.log('Passed simulated mic capture, preview, persistence, cancellation, delayed grant and denial');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.tap('#open-library');
  await page.fill('#search', 'Claves');
  await page.tap('.sound .assign');
  await pad('Q').locator('.pad-play').tap();
  assert.match(await pad('Q').innerText(), /Claves/);
  await pad('Q').locator('.pad-play').tap();
  await page.waitForFunction(() => window.hits.some(n => n < 0.1));
  await page.click('#open-library');
  await page.fill('#search', 'Test mic');
  page.once('dialog', dialog => dialog.accept());
  await page.click('.sound .delete');
  await page.waitForFunction(() => !document.querySelector('.sound'));
  await page.click('#close-library');
  assert.doesNotMatch(await pad('A').innerText(), /Test mic/);
  for (const [path, expected] of [['Keyboard', 26], ['Numpad', 9], ['Regular Soundboard', 25]]) {
    await load('html/' + path + '.html');
    assert.equal(await count('.pad'), expected);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  for (const path of ['home.html', 'html/Help.html', 'html/About Us.html', 'html/More Words.html', 'html/Updates.html']) {
    await page.goto(base + path);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  }
  assert.deepEqual(errors, []);
  console.log('Passed mobile assignment, sample deletion and original board and information links');
}

(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio']
  });
  try {
    await check(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
