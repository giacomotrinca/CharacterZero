const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const dnd5e = JSON.parse(
  fs.readFileSync(path.join(root, 'web', 'data', 'dnd5e.json'), 'utf8'),
);
const equipment = JSON.parse(
  fs.readFileSync(path.join(root, 'web', 'data', 'equipment.json'), 'utf8'),
);

const classes = new Map(dnd5e.classes.map(entry => [entry.value, entry]));
const races = new Map(dnd5e.races.map(entry => [entry.name, entry]));
const weaponIds = new Set(equipment.weapons.map(weapon => weapon.id));

test('class weapon proficiencies cover simple/martial and class-specific weapons', () => {
  assert.deepEqual(classes.get('barbaro').weapon_proficiencies.categories, ['simple', 'martial']);
  assert.deepEqual(classes.get('guerriero').weapon_proficiencies.categories, ['simple', 'martial']);
  assert.deepEqual(classes.get('bardo').weapon_proficiencies.categories, ['simple']);
  assert.ok(classes.get('bardo').weapon_proficiencies.weapons.includes('stocco'));
  assert.ok(classes.get('ladro').weapon_proficiencies.weapons.includes('balestra_a_mano'));
  assert.ok(classes.get('druido').weapon_proficiencies.weapons.includes('scimitarra'));
  assert.ok(classes.get('stregone').weapon_proficiencies.weapons.includes('balestra_leggera'));
  assert.deepEqual(classes.get('mago').multiclass_weapon_proficiencies.categories, []);
  assert.deepEqual(classes.get('warlock').multiclass_weapon_proficiencies.categories, ['simple']);
});

test('racial weapon proficiencies resolve to weapons in the equipment catalog', () => {
  assert.ok(races.get('Elfo Alto').weapon_proficiencies.weapons.includes('arco_lungo'));
  assert.ok(races.get('Elfo Oscuro').weapon_proficiencies.weapons.includes('balestra_a_mano'));
  assert.ok(races.get('Nano delle Montagne').weapon_proficiencies.weapons.includes('ascia_da_battaglia'));

  for (const entry of [...classes.values(), ...races.values()]) {
    for (const profile of [
      entry.weapon_proficiencies,
      entry.multiclass_weapon_proficiencies,
    ]) {
      for (const weaponId of profile?.weapons || []) {
        assert.ok(weaponIds.has(weaponId), `${entry.value || entry.name}: unknown ${weaponId}`);
      }
    }
  }
});
