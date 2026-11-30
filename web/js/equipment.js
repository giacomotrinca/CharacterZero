const EquipmentWidget = (() => {
  let catalogPromise = null;
  const ABILITY_LABELS = {
    str: 'FOR',
    dex: 'DES',
    con: 'COS',
    int: 'INT',
    wis: 'SAG',
    cha: 'CAR',
  };
  const EMPTY_EQUIPMENT = { weapons: [], armors: [], items: [] };

  function loadCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetch('/data/equipment.json')
        .then(response => {
          if (!response.ok) throw new Error('Impossibile caricare il catalogo equipaggiamento');
          return response.json();
        })
        .catch(error => {
          catalogPromise = null;
          throw error;
        });
    }
    return catalogPromise;
  }

  function normalizeEquipment(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return structuredClone(EMPTY_EQUIPMENT);
    }
    return {
      weapons: Array.isArray(value.weapons) ? value.weapons.map(item => ({ ...item })) : [],
      armors: Array.isArray(value.armors) ? value.armors.map(item => ({ ...item })) : [],
      items: Array.isArray(value.items) ? value.items.map(item => ({ ...item })) : [],
    };
  }

  function characterContext(sheet) {
    const data = sheet.data || {};
    const scores = Object.fromEntries(STATS.map(stat => [stat.key, 10]));
    const multiclass = MulticlassWidget.deserialize(data);
    const classes = multiclass.classes || [];
    const feats = new Set();
    if (typeof data.variant_feat === 'string') feats.add(data.variant_feat);
    for (const classEntry of classes) {
      for (const choice of classEntry.asi_choices || []) {
        if (choice?.kind === 'feat' && typeof choice.name === 'string') {
          feats.add(choice.name);
        }
      }
    }
    const classProficiencies = classes
      .map((entry, index) => {
        const definition = DndCache.classDef(entry.value);
        return index === 0
          ? definition?.weapon_proficiencies
          : definition?.multiclass_weapon_proficiencies;
      })
      .filter(Boolean);
    const raceProficiencies = DndCache.raceDef(data.race)?.weapon_proficiencies;
    if (raceProficiencies) classProficiencies.push(raceProficiencies);

    if (SchemaCache.usesClasses(sheet.kind)) {
      const stats = StatsWidget.deserialize(data);
      const asi = MulticlassWidget.asiBonuses(multiclass);
      for (const stat of STATS) {
        scores[stat.key] = StatsWidget.finalScore(stats, data.race, stat.key, asi);
      }
    } else if (data.stats && typeof data.stats === 'object') {
      for (const stat of STATS) {
        const score = Number(data.stats[stat.key]);
        if (Number.isInteger(score) && score >= 1 && score <= 30) {
          scores[stat.key] = score;
        }
      }
    }

    const totalLevel = MulticlassWidget.totalLevel(multiclass)
      || Number(data.level)
      || 1;
    return {
      scores,
      proficiencyBonus: profBonusFromLevel(totalLevel),
      classes,
      proficiencySets: classProficiencies,
      initiativeBonus: (feats.has('Allerta') ? 5 : 0) + safeBonus(data.initiative_bonus),
      passivePerceptionBonus: (feats.has('Osservatore') ? 5 : 0)
        + safeBonus(data.passive_perception_bonus),
      passivePerceptionExpertise: !!data.skill_expertise?.percezione,
      data,
    };
  }

  function abilityChoices(weapon) {
    return EquipmentRules.abilityChoices(weapon);
  }

  function defaultAbility(weapon, scores) {
    const choices = abilityChoices(weapon);
    if (choices.length === 1) return choices[0];
    return scores.dex > scores.str ? 'dex' : 'str';
  }

  function safeBonus(value) {
    const bonus = Number(value);
    return Number.isInteger(bonus) && bonus >= -20 && bonus <= 20 ? bonus : 0;
  }

  function safeQuantity(value) {
    const quantity = Number(value);
    return Number.isInteger(quantity) && quantity >= 1 && quantity <= 999 ? quantity : 1;
  }

  function formatModifier(value) {
    return `${value >= 0 ? '+' : ''}${value}`;
  }

  let _armorById = new Map();

  function render(container, sheet, equipment, catalog, context, statusMessage = '') {
    const weaponsById = new Map(catalog.weapons.map(weapon => [weapon.id, weapon]));
    _armorById = new Map(catalog.armors.map(armor => [armor.id, armor]));
    const weaponPropertyNames = new Map(
      catalog.weapon_properties.map(property => [property.id, property.name]),
    );
    const armorNames = new Map(catalog.armors.map(armor => [armor.id, armor.name]));
    const weaponsHtml = equipment.weapons.map((item, index) => {
      const weapon = weaponsById.get(item.id);
      if (!weapon) return unknownRow('weapon', index, item.id);
      const choices = abilityChoices(weapon);
      const ability = choices.includes(item.ability)
        ? item.ability
        : defaultAbility(weapon, context.scores);
      const proficiency = ['auto', 'yes', 'no'].includes(item.proficiency)
        ? item.proficiency
        : 'auto';
      const attackMode = ['normal', 'advantage', 'disadvantage'].includes(item.attack_mode)
        ? item.attack_mode
        : 'normal';
      const automatic = EquipmentRules.isProficient(weapon, context.proficiencySets);
      const proficiencyLabel = proficiency === 'auto'
        ? `Automatica: ${automatic ? 'competente' : 'non competente'}`
        : proficiency === 'yes' ? 'Forzata: competente' : 'Forzata: non competente';
      const damageDice = EquipmentRules.damageDice(weapon, !!item.two_handed);
      const properties = weapon.properties
        .map(property => weaponPropertyNames.get(property))
        .filter(Boolean)
        .map(escapeHtml)
        .join(' · ');
      const abilitySelect = choices.length > 1
        ? `<select data-field="ability" aria-label="Caratteristica per ${escapeHtml(weapon.name)}">
             ${choices.map(choice => `
               <option value="${choice}" ${choice === ability ? 'selected' : ''}>
                 ${ABILITY_LABELS[choice]}
               </option>`).join('')}
           </select>`
        : `<span class="equipment-ability-lock">${ABILITY_LABELS[ability]}</span>`;
      return `
        <article class="equipment-weapon-row" data-index="${index}">
          <div class="equipment-entry-heading">
            <div>
              <h4>${escapeHtml(weapon.name)} <span class="equipment-quantity">× <span data-role="quantity-display">${safeQuantity(item.quantity)}</span></span></h4>
              <p class="equipment-detail">${escapeHtml(damageDice || 'Nessun danno diretto')} ${weapon.damage_type ? `· ${escapeHtml(weapon.damage_type)}` : ''}</p>
              <p class="equipment-properties">${properties || 'Nessuna proprietà speciale'}</p>
            </div>
            <button type="button" class="ghost equipment-remove" data-action="remove-weapon" aria-label="Rimuovi ${escapeHtml(weapon.name)}">Rimuovi</button>
          </div>
          <div class="equipment-weapon-controls">
            <label>Quantità
              <input type="number" min="1" max="999" data-field="quantity" value="${safeQuantity(item.quantity)}">
            </label>
            <label>Competenza
              <select data-field="proficiency" aria-label="Competenza con ${escapeHtml(weapon.name)}">
                <option value="auto" ${proficiency === 'auto' ? 'selected' : ''}>${escapeHtml(proficiencyLabel)}</option>
                <option value="yes" ${proficiency === 'yes' ? 'selected' : ''}>Sì</option>
                <option value="no" ${proficiency === 'no' ? 'selected' : ''}>No</option>
              </select>
            </label>
            <label>Caratteristica
              ${abilitySelect}
            </label>
            <label>Bonus TPC
              <input type="number" min="-20" max="20" data-field="attack_bonus" value="${safeBonus(item.attack_bonus)}">
            </label>
            <label>Bonus danni
              <input type="number" min="-20" max="20" data-field="damage_bonus" value="${safeBonus(item.damage_bonus)}">
            </label>
            <label>Vantaggio TPC
              <select data-field="attack_mode">
                <option value="normal" ${attackMode === 'normal' ? 'selected' : ''}>Normale</option>
                <option value="advantage" ${attackMode === 'advantage' ? 'selected' : ''}>Vantaggio</option>
                <option value="disadvantage" ${attackMode === 'disadvantage' ? 'selected' : ''}>Svantaggio</option>
              </select>
            </label>
            <label class="equipment-check">
              <input type="checkbox" data-field="equipped" ${item.equipped !== false ? 'checked' : ''}>
              Equipaggiata
            </label>
            ${weapon.properties.includes('versatile') ? `
              <label class="equipment-check">
                <input type="checkbox" data-field="two_handed" ${item.two_handed ? 'checked' : ''}>
                Due mani
              </label>` : ''}
          </div>
          <div class="equipment-roll-actions">
            <button type="button" data-action="attack" ${item.equipped === false ? 'disabled' : ''}>Tira TPC</button>
            <button type="button" class="ghost" data-action="damage"
                    ${item.equipped === false || !damageDice ? 'disabled' : ''}>Tira danni</button>
          </div>
          <output class="equipment-roll-result" data-role="attack-result" aria-live="polite"></output>
          <output class="equipment-roll-result" data-role="damage-result" aria-live="polite"></output>
        </article>`;
    }).join('');

    const armorsHtml = equipment.armors.map((item, index) => {
      const armor = _armorById.get(item.id);
      if (!armor) return unknownRow('armor', index, item.id);
      const description = armor.category === 'shield'
        ? `+${armor.ac_bonus} CA · Scudo`
        : `CA ${armor.ac_base}${armor.dexterity_bonus === 'full'
          ? ' + DES'
          : armor.dexterity_bonus === 'max_2' ? ' + DES (max +2)' : ''}`
          + (armor.strength_min ? ` · FOR ${armor.strength_min}` : '')
          + (armor.stealth_disadvantage ? ' · Svantaggio Furtività' : '');
      return `
        <div class="equipment-armor-row" data-index="${index}">
          <div>
            <strong>${escapeHtml(armor.name)}</strong>
            <span class="equipment-detail">${escapeHtml(description)}</span>
          </div>
          <label class="equipment-check">
            <input type="checkbox" data-field="equipped" ${item.equipped !== false ? 'checked' : ''}>
            Indossata
          </label>
          <button type="button" class="ghost equipment-remove" data-action="remove-armor" aria-label="Rimuovi ${escapeHtml(armor.name)}">Rimuovi</button>
        </div>`;
    }).join('');

    const itemsHtml = equipment.items.map((item, index) => `
      <div class="equipment-item-row" data-index="${index}">
        <input type="text" maxlength="120" data-field="name" aria-label="Nome oggetto"
               value="${escapeHtml(item.name || '')}">
        <input type="number" min="1" max="999" data-field="quantity"
               aria-label="Quantità oggetto" value="${safeQuantity(item.quantity)}">
        <button type="button" class="ghost equipment-remove" data-action="remove-item"
                aria-label="Rimuovi ${escapeHtml(item.name || 'oggetto')}">Rimuovi</button>
      </div>`).join('');
    container.innerHTML = `
      <div class="equipment-heading">
        <div>
          <h3 class="card-title">Equipaggiamento</h3>
          <p class="muted">Tiri con modificatori di caratteristica, competenza e bonus dell'arma.</p>
        </div>
      </div>
      <section class="equipment-section">
        <h4>Armi</h4>
        ${weaponsHtml || '<p class="equipment-empty">Nessuna arma aggiunta.</p>'}
        <div class="equipment-add-row">
          <label for="equipment-weapon-select">Aggiungi arma</label>
          <select id="equipment-weapon-select">
            <option value="">Scegli un'arma…</option>
            ${catalog.weapons.map(weapon => `
              <option value="${escapeHtml(weapon.id)}">${escapeHtml(weapon.name)}</option>`).join('')}
          </select>
          <button id="equipment-add-weapon" type="button" class="ghost">Aggiungi</button>
        </div>
      </section>
      <section class="equipment-section" id="equipment-armor-list">
        <h4>Armature e scudi</h4>
        ${armorsHtml || '<p class="equipment-empty">Nessuna armatura o scudo aggiunto.</p>'}
        <div class="equipment-add-row">
          <label for="equipment-armor-select">Aggiungi armatura o scudo</label>
          <select id="equipment-armor-select">
            <option value="">Scegli un elemento…</option>
            ${catalog.armors.map(armor => `
              <option value="${escapeHtml(armor.id)}">${escapeHtml(armor.name)}</option>`).join('')}
          </select>
          <button id="equipment-add-armor" type="button" class="ghost">Aggiungi</button>
        </div>
      </section>
      <section class="equipment-section">
        <h4>Altro equipaggiamento</h4>
        ${itemsHtml || '<p class="equipment-empty">Nessun altro oggetto aggiunto.</p>'}
        <div class="equipment-add-row misc">
          <label for="equipment-item-name">Aggiungi oggetto</label>
          <input id="equipment-item-name" type="text" maxlength="120" placeholder="Es. corda, pozione">
          <button id="equipment-add-item" type="button" class="ghost">Aggiungi</button>
        </div>
      </section>
      <div class="equipment-footer">
        <p id="equipment-status" role="status" aria-live="polite">${escapeHtml(statusMessage)}</p>
        <button type="button" id="equipment-save">Salva equipaggiamento</button>
      </div>`;

    container.onclick = async event => {
      const button = event.target.closest('button[data-action], button[id^="equipment-"]');
      if (!button) return;
      if (button.dataset.action === 'attack') {
        try {
          await rollAttack(container, sheet, equipment, context, Number(button.closest('.equipment-weapon-row').dataset.index));
        } catch (error) {
          setStatus(container, error.message, true);
        }
        return;
      }
      if (button.dataset.action === 'damage') {
        try {
          await rollDamage(container, sheet, equipment, context, Number(button.closest('.equipment-weapon-row').dataset.index));
        } catch (error) {
          setStatus(container, error.message, true);
        }
        return;
      }

      let next;
      try {
        next = readCurrentState(container, equipment, catalog, context);
      } catch (error) {
        setStatus(container, error.message, true);
        return;
      }
      if (button.id === 'equipment-add-weapon') {
        const weaponId = container.querySelector('#equipment-weapon-select').value;
        const weapon = weaponsById.get(weaponId);
        if (!weapon) return setStatus(container, 'Scegli un’arma da aggiungere.', true);
        next.weapons.push({
          id: weaponId,
          quantity: 1,
          equipped: true,
          proficiency: 'auto',
          ability: defaultAbility(weapon, context.scores),
          attack_bonus: 0,
          damage_bonus: 0,
          two_handed: false,
        });
      } else if (button.id === 'equipment-add-armor') {
        const armorId = container.querySelector('#equipment-armor-select').value;
        const armor = _armorById.get(armorId);
        if (!armor) {
          return setStatus(container, 'Scegli un’armatura o uno scudo da aggiungere.', true);
        }
        for (const item of next.armors) {
          if ((_armorById.get(item.id)?.category === 'shield') === (armor.category === 'shield')) {
            item.equipped = false;
          }
        }
        next.armors.push({ id: armorId, equipped: true });
      } else if (button.id === 'equipment-add-item') {
        const name = container.querySelector('#equipment-item-name').value.trim();
        if (!name) return setStatus(container, 'Inserisci il nome dell’oggetto.', true);
        next.items.push({ name, quantity: 1 });
      } else if (button.dataset.action === 'remove-weapon') {
        next.weapons.splice(Number(button.closest('.equipment-weapon-row').dataset.index), 1);
      } else if (button.dataset.action === 'remove-armor') {
        next.armors.splice(Number(button.closest('.equipment-armor-row').dataset.index), 1);
      } else if (button.dataset.action === 'remove-item') {
        next.items.splice(Number(button.closest('.equipment-item-row').dataset.index), 1);
      } else if (button.id !== 'equipment-save') {
        return;
      }

      await persist(container, sheet, next, catalog);
    };
  }

  function unknownRow(kind, index, id) {
    const rowClass = kind === 'weapon'
      ? 'equipment-weapon-row equipment-unknown'
      : 'equipment-armor-row equipment-unknown';
    return `<div class="${rowClass}" data-index="${index}">
      <span>Elemento ${escapeHtml(id || 'sconosciuto')} non presente nel catalogo.</span>
      <button type="button" class="ghost equipment-remove" data-action="remove-${kind}">Rimuovi</button>
    </div>`;
  }

  function readCurrentState(container, previous, catalog, context) {
    const next = normalizeEquipment(previous);
    next.weapons = Array.from(container.querySelectorAll('.equipment-weapon-row'), row => {
      const index = Number(row.dataset.index);
      const item = { ...(previous.weapons[index] || {}) };
      const read = field => row.querySelector(`[data-field="${field}"]`);
      if (!catalog.weapons.some(weapon => weapon.id === item.id)) return item;
      item.quantity = readInteger(read('quantity'), 'Quantità arma', 1, 999);
      item.attack_bonus = readInteger(read('attack_bonus'), 'Bonus TPC', -20, 20);
      item.damage_bonus = readInteger(read('damage_bonus'), 'Bonus danni', -20, 20);
      if (read('equipped')) item.equipped = read('equipped').checked;
      if (read('two_handed')) item.two_handed = read('two_handed').checked;
      if (read('proficiency')) {
        item.proficiency = read('proficiency').value;
        if (!['auto', 'yes', 'no'].includes(item.proficiency)) {
          throw new Error('Selezione competenza non valida.');
        }
      }
      if (read('attack_mode')) {
        item.attack_mode = read('attack_mode').value;
        if (!['normal', 'advantage', 'disadvantage'].includes(item.attack_mode)) {
          throw new Error('Modalità del tiro non valida.');
        }
      }
      if (read('ability')) item.ability = read('ability').value;
      const weapon = catalog.weapons.find(definition => definition.id === item.id);
      if (weapon && !abilityChoices(weapon).includes(item.ability)) {
        item.ability = defaultAbility(weapon, context.scores);
      }
      return item;
    });
    next.armors = Array.from(container.querySelectorAll('.equipment-armor-row'), row => {
      const item = { ...(previous.armors[Number(row.dataset.index)] || {}) };
      const equipped = row.querySelector('[data-field="equipped"]');
      if (equipped) item.equipped = equipped.checked;
      return item;
    });
    next.items = Array.from(container.querySelectorAll('.equipment-item-row'), row => {
      const index = Number(row.dataset.index);
      const item = { ...(previous.items[index] || {}) };
      const name = row.querySelector('[data-field="name"]').value.trim();
      const quantity = readInteger(
        row.querySelector('[data-field="quantity"]'),
        'Quantità oggetto',
        1,
        999,
      );
      if (name) item.name = name;
      item.quantity = quantity;
      return item;
    });
    return next;
  }

  function readInteger(input, label, minimum, maximum) {
    const raw = input?.value.trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < minimum || value > maximum) {
      throw new Error(`${label}: inserisci un intero tra ${minimum} e ${maximum}.`);
    }
    return value;
  }

  async function persist(container, sheet, equipment, catalog) {
    const bodyArmors = equipment.armors.filter(item =>
      item.equipped && _armorById.get(item.id)?.category !== 'shield',
    );
    const shields = equipment.armors.filter(item =>
      item.equipped && _armorById.get(item.id)?.category === 'shield',
    );
    if (bodyArmors.length > 1 || shields.length > 1) {
      setStatus(container, 'Puoi indossare una sola armatura e impugnare uno scudo.', true);
      return;
    }
    setStatus(container, 'Salvataggio…');
    const button = container.querySelector('#equipment-save');
    if (button) button.disabled = true;
    try {
      const fresh = await api.get(sheet.id);
      const data = { ...(fresh.data || {}), equipment };
      await api.update(sheet.id, { data });
      const updated = { ...fresh, data, onSaved: sheet.onSaved };
      render(container, updated, equipment, catalog, characterContext(updated), 'Equipaggiamento salvato.');
      if (typeof sheet.onSaved === 'function') sheet.onSaved(updated);
    } catch (error) {
      setStatus(container, error.message, true);
      if (button) button.disabled = false;
    }
  }

  function setStatus(container, message, isError = false) {
    const status = container.querySelector('#equipment-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function selectedProficiency(item, weapon, context) {
    if (item.proficiency === 'yes') return true;
    if (item.proficiency === 'no') return false;
    return EquipmentRules.isProficient(weapon, context.proficiencySets);
  }

  async function rollAttack(container, sheet, equipment, context, index) {
    const row = container.querySelector(`.equipment-weapon-row[data-index="${index}"]`);
    const item = readCurrentState(container, equipment, _catalog, context).weapons[index];
    const weapon = _catalog.weapons.find(definition => definition.id === item.id);
    if (!weapon || item.equipped === false) return;
    const ability = item.ability || defaultAbility(weapon, context.scores);
    const proficient = selectedProficiency(item, weapon, context);
    const modifiers = EquipmentRules.calculateAttackBonus({
      weapon,
      ability,
      score: context.scores[ability],
      proficiencyBonus: context.proficiencyBonus,
      proficient,
      magicBonus: safeBonus(item.attack_bonus),
    });
    const mode = ['normal', 'advantage', 'disadvantage'].includes(item.attack_mode)
      ? item.attack_mode
      : 'normal';
    const result = EquipmentRules.rollCheck(modifiers.total, mode);
    const modeText = mode === 'normal'
      ? `d20: ${result.rolls[0]}`
      : `d20: ${result.rolls.join(' / ')} (${mode === 'advantage' ? 'vantaggio' : 'svantaggio'}: scelto ${result.kept})`;
    const proficiencyText = modifiers.proficiencyBonus
      ? ` · Competenza ${formatModifier(modifiers.proficiencyBonus)}`
      : ' · Senza competenza';
    row.querySelector('[data-role="attack-result"]').textContent =
      `${modeText} · ${ABILITY_LABELS[ability]} ${formatModifier(modifiers.abilityModifier)}`
      + `${proficiencyText} · Bonus TPC ${formatModifier(modifiers.magicBonus)}`
      + ` · Totale: ${result.total}`;
    try {
      const saved = await GameSessionWidget.appendRoll(sheet.id, {
        timestamp: new Date().toISOString(),
        label: `TPC · ${weapon.name}`,
        kind: 'attack',
        expression: 'd20',
        rolls: result.rolls,
        kept: result.kept,
        modifier: modifiers.total,
        total: result.total,
        mode,
      });
      if (!saved) setStatus(container, 'Avvia una sessione per registrare i tiri.');
    } catch (error) {
      setStatus(container, `TPC tirato, ma non registrato: ${error.message}`, true);
    }
  }

  async function rollDamage(container, sheet, equipment, context, index) {
    const row = container.querySelector(`.equipment-weapon-row[data-index="${index}"]`);
    const item = readCurrentState(container, equipment, _catalog, context).weapons[index];
    const weapon = _catalog.weapons.find(definition => definition.id === item.id);
    if (!weapon || item.equipped === false) return;
    const ability = item.ability || defaultAbility(weapon, context.scores);
    const expression = EquipmentRules.damageDice(weapon, !!item.two_handed);
    if (!expression) return;
    const dice = EquipmentRules.rollDice(expression);
    const bonus = EquipmentRules.calculateDamageBonus({
      weapon,
      ability,
      score: context.scores[ability],
      magicBonus: safeBonus(item.damage_bonus),
    });
    const total = Math.max(0, dice.total + bonus.total);
    const rolls = dice.rolls.length ? dice.rolls.join(' + ') : String(dice.total);
    row.querySelector('[data-role="damage-result"]').textContent =
      `${expression} (${rolls}) + ${ABILITY_LABELS[ability]} ${formatModifier(bonus.abilityModifier)}`
      + ` + Bonus ${formatModifier(bonus.magicBonus)} · ${weapon.damage_type}`
      + ` · Totale: ${total}`;
    try {
      const saved = await GameSessionWidget.appendRoll(sheet.id, {
        timestamp: new Date().toISOString(),
        label: `Danni · ${weapon.name}`,
        kind: 'damage',
        expression,
        rolls: dice.rolls,
        kept: dice.total,
        modifier: bonus.total,
        total,
        mode: 'normal',
      });
      if (!saved) setStatus(container, 'Avvia una sessione per registrare i tiri.');
    } catch (error) {
      setStatus(container, `Danni tirati, ma non registrati: ${error.message}`, true);
    }
  }

  function formatModifier(value) {
    return `${value >= 0 ? '+' : ''}${value}`;
  }

  async function mount(container, sheet, onSaved = null) {
    if (!container) return;
    container.innerHTML = `
      <div class="card equipment-card">
        <h3 class="card-title">Equipaggiamento</h3>
        <p class="muted">Caricamento catalogo…</p>
      </div>`;
    try {
      _catalog = await loadCatalog();
      const equipment = normalizeEquipment(sheet.data?.equipment);
      const sheetWithCallback = { ...sheet, onSaved };
      render(container, sheetWithCallback, equipment, _catalog, characterContext(sheet));
    } catch (error) {
      container.innerHTML = `<div class="card equipment-card">
        <h3 class="card-title">Equipaggiamento</h3>
        <p class="error">${escapeHtml(error.message)}</p>
      </div>`;
    }
  }

  return { mount, contextFor: characterContext, getCatalog: loadCatalog };
})();
