const RollWidget = (() => {
  const MODES = [
    ['normal', 'Normale'],
    ['advantage', 'Vantaggio'],
    ['disadvantage', 'Svantaggio'],
  ];

  function characterContext(sheet) {
    const data = sheet.data || {};
    const multiclass = MulticlassWidget.deserialize(data);
    const equipmentContext = EquipmentWidget.contextFor(sheet);
    const primaryClass = multiclass.classes[0]?.value || data.class;
    const proficientSaves = new Set([
      ...DndCache.saveProfs(primaryClass),
      ...MulticlassWidget.featSaveProfs(multiclass),
    ]);
    const totalLevel = MulticlassWidget.totalLevel(multiclass)
      || Number(data.level)
      || 1;
    return {
      ...equipmentContext,
      data,
      proficientSaves,
      initiativeBonus: equipmentContext.initiativeBonus,
    };
  }

  function optionsFor(kind) {
    if (kind === 'initiative') {
      return [{ value: 'initiative', label: 'Iniziativa', ability: 'dex' }];
    }
    if (kind === 'skill') {
      return DndCache.skills().map(skill => ({
        value: skill.key,
        label: skill.label,
        ability: skill.ability,
      }));
    }
    return STATS.map(stat => ({
      value: stat.key,
      label: stat.label,
      ability: stat.key,
    }));
  }

  function render(container, sheet, context) {
    const skills = context.data.skills && typeof context.data.skills === 'object'
      ? context.data.skills
      : {};
    const kind = container.querySelector('#roll-kind')?.value || 'check';
    const selected = container.querySelector('#roll-target')?.value;
    const options = optionsFor(kind);
    const target = options.find(option => option.value === selected)?.value
      || options[0]?.value;
    const targetHidden = kind === 'initiative' ? ' hidden' : '';

    container.innerHTML = `
      <div class="card roll-card">
        <div class="roll-heading">
          <div>
            <h3 class="card-title">Tiri</h3>
            <p class="muted">Prove, abilità e tiri salvezza con i modificatori della scheda.</p>
          </div>
          <span class="roll-proficiency">Bonus competenza +${context.proficiencyBonus}</span>
        </div>
        <div class="roll-controls">
          <label for="roll-kind">Tipo
            <select id="roll-kind">
              <option value="check" ${kind === 'check' ? 'selected' : ''}>Caratteristica</option>
              <option value="skill" ${kind === 'skill' ? 'selected' : ''}>Abilità</option>
              <option value="save" ${kind === 'save' ? 'selected' : ''}>Tiro salvezza</option>
              <option value="initiative" ${kind === 'initiative' ? 'selected' : ''}>Iniziativa</option>
            </select>
          </label>
          <label for="roll-target" class="roll-target-label${targetHidden}">${kind === 'skill' ? 'Abilità' : 'Caratteristica'}
            <select id="roll-target">
              ${options.map(option => `
                <option value="${escapeHtml(option.value)}" ${option.value === target ? 'selected' : ''}>
                  ${escapeHtml(option.label)}
                </option>`).join('')}
            </select>
          </label>
          <label for="roll-mode">Modalità
            <select id="roll-mode">
              ${MODES.map(([value, label]) => `
                <option value="${value}">${label}</option>`).join('')}
            </select>
          </label>
          <button type="button" id="roll-button">Tira</button>
        </div>
        <output id="roll-result" class="roll-result" aria-live="polite"></output>
        <p id="roll-status" class="roll-status" role="status" aria-live="polite"></p>
      </div>`;

    container.querySelector('#roll-kind').addEventListener('change', () => {
      const newKind = container.querySelector('#roll-kind').value;
      const newOptions = optionsFor(newKind);
      container.querySelector('#roll-target').innerHTML = newOptions.map(option => `
        <option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`).join('');
      container.querySelector('.roll-target-label').classList.toggle(
        'hidden',
        newKind === 'initiative',
      );
      container.querySelector('label[for="roll-target"]').firstChild.textContent =
        newKind === 'initiative' ? 'Tipo'
          : newKind === 'skill' ? 'Abilità' : 'Caratteristica';
    });

    container.querySelector('#roll-button').addEventListener('click', async event => {
      const button = event.currentTarget;
      const selectedKind = container.querySelector('#roll-kind').value;
      const selectedTarget = container.querySelector('#roll-target').value;
      const mode = container.querySelector('#roll-mode').value;
      const option = optionsFor(selectedKind).find(entry => entry.value === selectedTarget);
      if (!option) return;

      const abilityModifier = EquipmentRules.abilityModifier(context.scores[option.ability]);
      let proficiency = 0;
      let bonusLabel = 'competenza';
      let label = '';
      let kindForLog = 'check';
      if (selectedKind === 'initiative') {
        proficiency = context.initiativeBonus;
        bonusLabel = 'bonus iniziativa';
        label = 'Iniziativa';
        kindForLog = 'initiative';
      } else if (selectedKind === 'skill') {
        const proficient = !!skills[selectedTarget];
        proficiency = proficient ? context.proficiencyBonus : 0;
        label = option.label;
        kindForLog = 'skill';
      } else if (selectedKind === 'save') {
        const proficient = context.proficientSaves.has(selectedTarget);
        proficiency = proficient ? context.proficiencyBonus : 0;
        label = `TS ${option.label}`;
        kindForLog = 'save';
      } else {
        label = `Prova ${option.label}`;
      }

      const modifier = abilityModifier + proficiency;
      const result = EquipmentRules.rollCheck(modifier, mode);
      const ability = STATS.find(stat => stat.key === option.ability);
      const rollText = result.rolls.length === 1
        ? `d20: ${result.rolls[0]}`
        : `d20: ${result.rolls.join(' / ')} (${result.mode === 'advantage' ? 'vantaggio' : 'svantaggio'}: scelto ${result.kept})`;
      const proficiencyText = proficiency
        ? ` · ${bonusLabel} ${formatModifier(proficiency)}`
        : '';
      container.querySelector('#roll-result').textContent =
        `${label}: ${rollText} · ${ability?.short || option.ability.toUpperCase()} `
        + `${formatModifier(abilityModifier)}${proficiencyText} · Totale: ${result.total}`;
      const status = container.querySelector('#roll-status');
      status.textContent = '';
      button.disabled = true;
      const entry = {
        timestamp: new Date().toISOString(),
        label,
        kind: kindForLog,
        expression: 'd20',
        rolls: result.rolls,
        kept: result.kept,
        modifier: result.modifier,
        total: result.total,
        mode: result.mode,
      };
      try {
        const saved = await GameSessionWidget.appendRoll(sheet.id, entry);
        status.textContent = saved
          ? 'Tiro registrato nella sessione attiva.'
          : 'Nessuna sessione attiva: tiro non registrato.';
      } catch (error) {
        status.textContent = `Tiro effettuato, ma non registrato: ${error.message}`;
      } finally {
        button.disabled = false;
      }
    });
  }

  function formatModifier(value) {
    return `${value >= 0 ? '+' : ''}${value}`;
  }

  async function mount(container, sheet) {
    if (!container) return;
    try {
      render(container, sheet, characterContext(sheet));
    } catch (error) {
      container.innerHTML = `<div class="card roll-card">
        <h3 class="card-title">Tiri</h3>
        <p class="error">${escapeHtml(error.message)}</p>
      </div>`;
    }
  }

  return { mount };
})();
