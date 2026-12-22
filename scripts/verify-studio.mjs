import { readFile, stat } from 'node:fs/promises';
import assert from 'node:assert/strict';

const relative = (name) => new URL('../' + name, import.meta.url);
const file = (name) => relative('public/assets/studio/' + name);
const json = async (name) =>
  JSON.parse(await readFile(relative('src/studio/' + name + '.json'), 'utf8'));

// Fail the build if an author-only study or an external buffer replaces the release copy.
const binary = await readFile(file('kiallo-starlight-a18-1.vrm'));
assert.equal(binary.toString('ascii', 0, 4), 'glTF');
assert.equal(binary.readUInt32LE(8), binary.length);
const gltf = JSON.parse(binary.toString('utf8', 20, 20 + binary.readUInt32LE(12)));
const { meta, humanoid, expressions, specVersion } = gltf.extensions.VRMC_vrm;
assert.equal(specVersion, '1.0');
assert.equal(meta.version, 'A18.1');
assert.equal(meta.avatarPermission, 'everyone');
assert.equal(meta.allowRedistribution, false);
assert.equal(meta.modification, 'allowModification');
assert.equal(
  meta.otherLicenseUrl,
  'https://github.com/KialloOfficial/kiallo/blob/main/ASSET-LICENSE.md',
);
assert.ok(humanoid.humanBones.jaw);
assert.ok([...gltf.images, ...gltf.buffers].every((item) => !item.uri));
for (const key of ['aa', 'ih', 'ou', 'ee', 'oh', 'blink']) assert.ok(expressions.preset[key], key);

const samples = await json('samples'),
  tracks = await json('visemes');
assert.equal(samples.length, 3);
assert.equal(tracks.length, samples.length);
for (const [i, { name, peaks, duration }] of samples.entries()) {
  assert.ok((await stat(file(name + '.mp3'))).size > 0);
  assert.ok(peaks.length === 64 && peaks.some((p) => p > 0));
  assert.ok(Math.abs(tracks[i].length - duration * 30) < 1, name + ' duration');
  assert.ok(
    tracks[i].every(
      (frame) => frame.length === 5 && frame.every((w) => Number.isInteger(w) && w >= 0 && w <= 255),
    ),
    name + ' vowels',
  );
  assert.ok(tracks[i].some((frame) => Math.max(...frame) > 0));
}
for (const camera of ['bust', 'full'])
  for (const view of [0, 12, 24, 36])
    assert.ok((await stat(file(camera + '-' + view + '.webp'))).size > 0);
const png = await readFile(file('kiallo-starlight.png'));
assert.equal(png.readUInt32BE(16), 4800);
assert.equal(png.readUInt32BE(20), 3200);
assert.equal(png[25], 6); // RGBA
console.log('Checked the VRM release, turnarounds, audio and lip-sync tracks.');
