const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createElement(id) {
  const listeners = {};
  return {
    id,
    listeners,
    value: '',
    disabled: false,
    innerHTML: '',
    classList: {
      add() {},
      remove() {},
      toggle() {},
    },
    addEventListener(type, callback) {
      listeners[type] = callback;
    },
    querySelectorAll() {
      return [];
    },
    focus() {},
    setAttribute() {},
  };
}

async function createEditHarness({ clearOptionalFields = true } = {}) {
  const elements = new Map();
  const savedUpdates = [];
  const originalSheet = {
    id: 7,
    kind: 'character',
    subtype: 'human',
    name: 'Aragorn',
    data: {
      race: 'Elfo',
      background: 'Soldato',
      sources: ['phb'],
    },
  };

  const document = {
    body: { appendChild() {} },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement(id));
      return elements.get(id);
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const context = {
    URLSearchParams,
    document,
    window: { location: { search: '?id=7', href: '' }, scrollX: 0, scrollY: 0 },
    escapeHtml: value => String(value ?? ''),
    UI: {
      skeleton() {},
      toast() {},
    },
    api: {
      async get() {
        return structuredClone(originalSheet);
      },
      async update(id, payload) {
        savedUpdates.push({ id, payload });
      },
      async remove() {},
    },
    SchemaCache: {
      async load() {},
      usesClasses() { return true; },
      kindLabel() { return 'Personaggio'; },
      subtypeLabel() { return 'Umano'; },
    },
    DndCache: {
      async load() {},
      async loadSpells() {},
      manuals() { return [{ value: 'phb', label: 'Manuale del Giocatore' }]; },
      races(sources) { return sources.length ? [{ name: 'Elfo' }] : []; },
      backgrounds(sources) { return sources.length ? [{ name: 'Soldato' }] : []; },
      raceDef(name) { return name ? { name } : null; },
      classDef() { return { value: 'guerriero' }; },
      isEffectiveCaster() { return false; },
    },
    FeaturesCache: { async load() {} },
    MulticlassWidget: {
      deserialize() {
        return { classes: [{ value: 'guerriero', levels: 1 }] };
      },
      validate() { return []; },
      asiBonuses() { return {}; },
      serialize(state) {
        return { classes: state.classes, level: 1 };
      },
      render() {},
    },
    StatsWidget: {
      deserialize() { return {}; },
      validate() { return []; },
      serialize() { return {}; },
      render() {},
    },
    SkillsWidget: {
      deserialize() { return {}; },
      validate() { return []; },
      serialize() { return {}; },
      render() {},
    },
    SpellsWidget: {
      normalize() { return {}; },
      validate() { return []; },
      render() {},
    },
    TokenWidget: {
      deserialize() { return {}; },
      serialize() { return {}; },
      render() {},
    },
    STATS: [],
    profBonusFromLevel() { return 2; },
    setTimeout,
  };
  context.globalThis = context;

  const sourcePath = path.join(__dirname, '..', 'web', 'js', 'sheet.js');
  vm.runInNewContext(fs.readFileSync(sourcePath, 'utf8'), context, {
    filename: sourcePath,
  });

  // The page bootstrap is asynchronous. Suppress view rendering; this test targets
  // the real edit/save handlers while the widgets and network are isolated.
  context.renderView = () => {};
  await new Promise(resolve => setImmediate(resolve));

  context.renderEdit();
  elements.get('f-name').value = 'Aragorn';

  if (clearOptionalFields) {
    const manualGrid = elements.get('f-manuals');
    manualGrid.listeners.click({
      target: {
        closest() {
          return { dataset: { manual: 'phb' } };
        },
      },
    });

    const backgroundSelect = elements.get('f-background');
    backgroundSelect.value = '';
    backgroundSelect.listeners.change();
  }

  await elements.get('save-btn').listeners.click();

  return savedUpdates[0]?.payload?.data;
}

test('editing can clear optional race, background, and source fields', async () => {
  const savedData = await createEditHarness();

  assert.ok(savedData, 'the edit flow should save the updated data');
  assert.equal(Object.hasOwn(savedData, 'race'), false);
  assert.equal(Object.hasOwn(savedData, 'background'), false);
  assert.equal(Object.hasOwn(savedData, 'sources'), false);
});

test('editing preserves selected optional race, background, and source fields', async () => {
  const savedData = await createEditHarness({ clearOptionalFields: false });

  assert.equal(savedData.race, 'Elfo');
  assert.equal(savedData.background, 'Soldato');
  assert.deepEqual(savedData.sources, ['phb']);
});
