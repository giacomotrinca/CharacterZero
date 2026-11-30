const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const statsSource = fs.readFileSync(
  path.join(__dirname, '..', 'web', 'js', 'stats.js'),
  'utf8',
);

function createStatsContext() {
  const stats = [
    { key: 'str', label: 'Forza', short: 'FOR' },
    { key: 'dex', label: 'Destrezza', short: 'DES' },
    { key: 'con', label: 'Costituzione', short: 'COS' },
    { key: 'int', label: 'Intelligenza', short: 'INT' },
    { key: 'wis', label: 'Saggezza', short: 'SAG' },
    { key: 'cha', label: 'Carisma', short: 'CAR' },
  ];
  const context = {
    STATS: stats,
    POINT_BUY_COST: { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 },
    POINT_BUY_BUDGET: 27,
    statMod(score) { return Math.floor((score - 10) / 2); },
    fmtMod(modifier) { return `${modifier >= 0 ? '+' : ''}${modifier}`; },
    DndCache: {
      raceDef(name) {
        return name === 'Mezzelfo'
          ? { name, half_elf_special: true, stat_bonuses: { cha: 2 } }
          : null;
      },
      featMeta() { return null; },
      feats() { return []; },
    },
    UI: { preserveScroll(callback) { callback(); } },
  };
  vm.createContext(context);
  vm.runInContext(statsSource, context, { filename: 'stats.js' });
  return context;
}

test('half-elf gets +2 Charisma and +1 to two other distinct abilities', () => {
  const context = createStatsContext();
  const result = vm.runInContext(`(() => {
    const state = StatsWidget.defaultState();
    state.variant_bonuses = ['str', 'dex'];
    return {
      scores: Object.fromEntries(STATS.map(stat => [
        stat.key,
        StatsWidget.finalScore(state, 'Mezzelfo', stat.key),
      ])),
      errors: StatsWidget.validate(state, 'Mezzelfo'),
    };
  })()`, context);

  assert.equal(result.scores.str, 11);
  assert.equal(result.scores.dex, 11);
  assert.equal(result.scores.cha, 12);
  assert.equal(result.errors.length, 0);
});

test('half-elf rejects missing or duplicate flexible ability bonuses', () => {
  const context = createStatsContext();
  const result = vm.runInContext(`(() => {
    const state = StatsWidget.defaultState();
    const missing = StatsWidget.validate(state, 'Mezzelfo');
    state.variant_bonuses = ['str', 'str'];
    const duplicate = StatsWidget.validate(state, 'Mezzelfo');
    state.variant_bonuses = ['cha', 'dex'];
    const fixedAbility = StatsWidget.validate(state, 'Mezzelfo');
    return { missing, duplicate, fixedAbility };
  })()`, context);

  assert.equal(result.missing.length, 1);
  assert.equal(result.duplicate.length, 1);
  assert.equal(result.fixedAbility.length, 1);
});
