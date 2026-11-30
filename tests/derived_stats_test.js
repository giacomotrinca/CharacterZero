const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sourcePath = path.join(__dirname, '..', 'web', 'js', 'derived-stats.js');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(sourcePath, 'utf8'), context, {
  filename: 'derived-stats.js',
});
const DerivedStats = vm.runInContext('DerivedStats', context);

test('armor class applies armor dexterity rules and one shield bonus', () => {
  const medium = DerivedStats.calculateArmorClass({
    armor: {
      name: 'Corazza di Scaglie',
      category: 'medium',
      ac_base: 14,
      dexterity_bonus: 'max_2',
    },
    dexterityModifier: 4,
    constitutionModifier: 2,
    wisdomModifier: 2,
    classes: [],
    shieldEquipped: true,
  });
  assert.equal(medium.value, 18);

  const heavy = DerivedStats.calculateArmorClass({
    armor: {
      name: 'Armatura Completa',
      category: 'heavy',
      ac_base: 18,
      dexterity_bonus: 'none',
    },
    dexterityModifier: 3,
    constitutionModifier: 0,
    wisdomModifier: 0,
    classes: [],
    shieldEquipped: false,
  });
  assert.equal(heavy.value, 18);
});

test('unarmored defense uses Barbarian or Monk formulas without stacking them', () => {
  const barbarian = DerivedStats.calculateArmorClass({
    armor: null,
    dexterityModifier: 2,
    constitutionModifier: 3,
    wisdomModifier: 4,
    classes: ['barbaro', 'monaco'],
    shieldEquipped: true,
  });
  assert.equal(barbarian.value, 17);
  assert.match(barbarian.formula, /Barbaro/);

  const monk = DerivedStats.calculateArmorClass({
    armor: null,
    dexterityModifier: 2,
    constitutionModifier: 3,
    wisdomModifier: 4,
    classes: ['monaco'],
    shieldEquipped: false,
  });
  assert.equal(monk.value, 16);
  assert.match(monk.formula, /Monaco/);
});

test('initiative and passive Perception include applicable bonuses', () => {
  assert.equal(DerivedStats.initiative({ dexterityModifier: -1, bonus: 5 }).value, 4);
  assert.equal(
    DerivedStats.passivePerception({
      wisdomModifier: 3,
      proficiencyBonus: 2,
      proficient: true,
      expertise: true,
      bonus: 5,
    }).value,
    22,
  );
});
