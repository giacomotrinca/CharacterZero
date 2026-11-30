const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const features = JSON.parse(
  fs.readFileSync(path.join(root, 'web', 'data', 'features.json'), 'utf8'),
);
const dnd5e = JSON.parse(
  fs.readFileSync(path.join(root, 'web', 'data', 'dnd5e.json'), 'utf8'),
);
const featureCacheSource = fs.readFileSync(
  path.join(root, 'web', 'js', 'features.js'),
  'utf8',
);

async function loadFeatureCache() {
  const context = {
    sessionStorage: {
      getItem() { return null; },
      setItem() {},
    },
    fetch: async () => ({ ok: true, json: async () => features }),
  };
  vm.createContext(context);
  vm.runInContext(featureCacheSource, context, { filename: 'features.js' });
  return vm.runInContext(`(async () => {
    await FeaturesCache.load();
    return {
      elf: FeaturesCache.raceFeatures('Elfo Alto'),
      woodElf: FeaturesCache.raceFeatures('Elfo dei Boschi'),
      darkElf: FeaturesCache.raceFeatures('Elfo Oscuro'),
      halfElf: FeaturesCache.raceFeatures('Mezzelfo'),
      acolyte: FeaturesCache.backgroundFeatures('Accolito'),
      charlatan: FeaturesCache.backgroundFeatures('Ciarlatano'),
      entertainer: FeaturesCache.backgroundFeatures('Intrattenitore'),
      waterdeep: FeaturesCache.backgroundFeatures('Nobile di Waterdeep'),
      partial: FeaturesCache.raceFeatures('Elfo'),
      unsupported: FeaturesCache.backgroundFeatures('Forestiero'),
      partialSubclass: FeaturesCache.subclassFeatures('Dominio della'),
      subclass: FeaturesCache.subclassFeatures('Dominio della Vita', 20),
    };
  })()`, context);
}

test('canonical races and backgrounds resolve only through explicit aliases', async () => {
  const result = await loadFeatureCache();

  assert.ok(result.elf.length > 0, 'Elfo Alto should resolve its feature list');
  assert.ok(result.woodElf.length > 0, 'Elfo dei Boschi should resolve its feature list');
  assert.ok(result.darkElf.length > 0, 'Elfo Oscuro should resolve its feature list');
  assert.ok(result.halfElf.length > 0, 'Mezzelfo should resolve its feature list');
  assert.ok(result.acolyte.length > 0, 'Accolito should resolve its background feature');
  assert.ok(result.charlatan.length > 0, 'Ciarlatano should resolve its background feature');
  assert.ok(result.entertainer.length > 0, 'Intrattenitore should resolve its background feature');
  assert.ok(result.waterdeep.length > 0, 'Nobile di Waterdeep should resolve its background feature');
  assert.equal(result.partial.length, 0, 'a partial race name must not match an arbitrary race');
  assert.equal(result.unsupported.length, 0, 'an unmatched background must stay unassociated');
  assert.equal(result.partialSubclass.length, 0, 'a partial subclass name must not match');
  assert.ok(result.subclass.length > 0, 'an exact subclass name should resolve');

  for (const [section, aliases] of Object.entries(features.aliases)) {
    const canonicalNames = new Set(
      (section === 'race_features' ? dnd5e.races : dnd5e.backgrounds)
        .map(entry => entry.name),
    );
    for (const [canonicalName, featureKey] of Object.entries(aliases)) {
      assert.ok(
        canonicalNames.has(canonicalName),
        `${section} alias ${canonicalName} must exist in dnd5e.json`,
      );
      assert.ok(
        Object.hasOwn(features[section], featureKey),
        `${section} alias ${canonicalName} must target an existing feature group`,
      );
    }
  }
});
