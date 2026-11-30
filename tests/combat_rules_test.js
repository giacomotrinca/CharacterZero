const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sourcePath = path.join(__dirname, '..', 'web', 'js', 'combat-rules.js');
const context = {};
vm.createContext(context);
vm.runInContext(fs.readFileSync(sourcePath, 'utf8'), context, {
  filename: 'combat-rules.js',
});
const CombatRules = vm.runInContext('CombatRules', context);

test('initiative order sorts rolled entries first, then score and Dexterity ties', () => {
  const participants = [
    { id: 'goblin', name: 'Goblin', initiative: 15, dex_modifier: 2, initiative_rolled: true },
    { id: 'hero', name: 'Eroe', initiative: 15, dex_modifier: 3, initiative_rolled: true },
    { id: 'ogre', name: 'Ogre', initiative: 0, dex_modifier: 0, initiative_rolled: false },
    { id: 'mage', name: 'Mago', initiative: 18, dex_modifier: 1, initiative_rolled: true },
  ];

  assert.deepEqual(
    JSON.parse(JSON.stringify(CombatRules.sortParticipants(participants).map(p => p.id))),
    ['mage', 'hero', 'goblin', 'ogre'],
  );
});

test('initiative selection marks participants and chooses the first after all are rolled', () => {
  const combat = {
    round: 1,
    current_id: null,
    participants: [
      { id: 'hero', name: 'Eroe', initiative: 0, dex_modifier: 2, initiative_rolled: false },
      { id: 'goblin', name: 'Goblin', initiative: 0, dex_modifier: 1, initiative_rolled: false },
    ],
  };
  const first = CombatRules.setInitiative(combat, 'hero', 14);
  assert.equal(first.current_id, null);
  const second = CombatRules.setInitiative(first, 'goblin', 18);
  assert.equal(second.current_id, 'goblin');
  assert.equal(second.participants[0].id, 'goblin');
});

test('turn advance decrements the active actor conditions and wraps the round', () => {
  const combat = {
    round: 3,
    current_id: 'hero',
    participants: [
      {
        id: 'goblin',
        name: 'Goblin',
        initiative: 16,
        dex_modifier: 2,
        initiative_rolled: true,
        conditions: [],
      },
      {
        id: 'hero',
        name: 'Eroe',
        initiative: 12,
        dex_modifier: 1,
        initiative_rolled: true,
        conditions: [
          { name: 'frightened', remaining_turns: 1 },
          { name: 'poisoned', remaining_turns: 2 },
          { name: 'prone', remaining_turns: null },
        ],
      },
    ],
  };

  const next = CombatRules.advanceTurn(combat);
  assert.equal(next.round, 4);
  assert.equal(next.current_id, 'goblin');
  assert.deepEqual(
    JSON.parse(JSON.stringify(next.participants[1].conditions)),
    [
      { name: 'poisoned', remaining_turns: 1 },
      { name: 'prone', remaining_turns: null },
    ],
  );
});

test('turn advance is blocked until every participant has rolled initiative', () => {
  const combat = {
    round: 1,
    current_id: 'hero',
    participants: [
      { id: 'hero', name: 'Eroe', initiative: 10, dex_modifier: 1, initiative_rolled: true },
      { id: 'goblin', name: 'Goblin', initiative: 0, dex_modifier: 2, initiative_rolled: false },
    ],
  };
  assert.throws(() => CombatRules.advanceTurn(combat), /initiative/);
});
