const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const rulesPath = path.join(root, 'web', 'js', 'equipment-rules.js');
const rulesAvailable = fs.existsSync(rulesPath);

function loadRules() {
  const context = {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(rulesPath, 'utf8'), context, {
    filename: 'equipment-rules.js',
  });
  return vm.runInContext('EquipmentRules', context);
}

if (!rulesAvailable) {
  test('equipment roll rules module is present', () => {
    assert.ok(rulesAvailable, 'create equipment-rules.js for weapon roll calculations');
  });
} else {
  const rules = loadRules();
  const dagger = {
    id: 'pugnale',
    category: 'simple_melee',
    properties: ['accurata', 'lancio', 'leggera'],
    damage_dice: '1d4',
    damage_type: 'perforanti',
  };

  test('finesse weapons allow Strength or Dexterity and proficiency uses categories', () => {
    assert.deepEqual(Array.from(rules.abilityChoices(dagger)), ['str', 'dex']);
    assert.equal(
      rules.isProficient(dagger, [{ categories: ['simple'], weapons: [] }]),
      true,
    );
    assert.equal(
      rules.isProficient(dagger, [{ categories: ['martial'], weapons: [] }]),
      false,
    );
    assert.equal(
      rules.isProficient(dagger, [{ categories: [], weapons: ['pugnale'] }]),
      true,
    );
  });

  test('attack bonus adds ability, proficiency when trained, and magic bonus', () => {
    const trained = rules.calculateAttackBonus({
      weapon: dagger,
      ability: 'dex',
      score: 16,
      proficiencyBonus: 3,
      proficient: true,
      magicBonus: 1,
    });
    assert.deepEqual(JSON.parse(JSON.stringify(trained)), {
      abilityModifier: 3,
      proficiencyBonus: 3,
      magicBonus: 1,
      total: 7,
    });

    const untrained = rules.calculateAttackBonus({
      weapon: dagger,
      ability: 'str',
      score: 8,
      proficiencyBonus: 3,
      proficient: false,
      magicBonus: 0,
    });
    assert.equal(untrained.total, -1);
    assert.equal(untrained.proficiencyBonus, 0);
  });

  test('damage bonus uses ability and item bonuses but not proficiency', () => {
    const result = rules.calculateDamageBonus({
      weapon: dagger,
      ability: 'dex',
      score: 16,
      magicBonus: 1,
      flatBonus: 2,
    });
    assert.equal(result.abilityModifier, 3);
    assert.equal(result.total, 6);
  });

  test('versatile damage switches dice only when wielded with two hands', () => {
    const longsword = {
      ...dagger,
      properties: ['versatile'],
      damage_dice: '1d8',
      versatile_damage: '1d10',
    };
    assert.equal(rules.damageDice(longsword, false), '1d8');
    assert.equal(rules.damageDice(longsword, true), '1d10');
  });

  test('damage roller supports dice and fixed damage expressions', () => {
    assert.deepEqual(
      JSON.parse(JSON.stringify(rules.rollDice('2d6', () => 0.5))),
      { rolls: [4, 4], total: 8 },
    );
    assert.deepEqual(
      JSON.parse(JSON.stringify(rules.rollDice('1', () => 0))),
      { rolls: [], total: 1 },
    );
    assert.throws(() => rules.rollDice('2d0'));
  });

  test('ability rolls apply advantage or disadvantage by choosing one d20', () => {
    const values = [0.2, 0.8];
    const advantage = rules.rollCheck(3, 'advantage', () => values.shift());
    assert.deepEqual(JSON.parse(JSON.stringify(advantage)), {
      rolls: [5, 17],
      kept: 17,
      modifier: 3,
      total: 20,
      mode: 'advantage',
    });

    const disadvantageValues = [0.2, 0.8];
    const disadvantage = rules.rollCheck(
      -1,
      'disadvantage',
      () => disadvantageValues.shift(),
    );
    assert.deepEqual(JSON.parse(JSON.stringify(disadvantage)), {
      rolls: [5, 17],
      kept: 5,
      modifier: -1,
      total: 4,
      mode: 'disadvantage',
    });
  });
}
