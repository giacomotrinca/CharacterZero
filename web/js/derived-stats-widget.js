const DerivedStatsWidget = (() => {
  async function mount(container, sheet) {
    if (!container) return;
    container.innerHTML = `
      <div class="card derived-stats-card">
        <h3 class="card-title">Valori derivati</h3>
        <p class="muted">Calcolo dei valori attuali dalla scheda e dall'equipaggiamento…</p>
      </div>`;
    try {
      const [catalog, context] = await Promise.all([
        EquipmentWidget.getCatalog(),
        Promise.resolve(EquipmentWidget.contextFor(sheet)),
      ]);
      const data = sheet.data || {};
      const gear = data.equipment || {};
      const armorById = new Map(catalog.armors.map(armor => [armor.id, armor]));
      const armors = Array.isArray(gear.armors) ? gear.armors : [];
      const armor = armors
        .filter(item => item.equipped !== false)
        .map(item => armorById.get(item.id))
        .find(item => item && item.category !== 'shield') || null;
      const shieldEquipped = armors.some(item =>
        item.equipped !== false && armorById.get(item.id)?.category === 'shield',
      );
      const abilityModifier = ability =>
        EquipmentRules.abilityModifier(context.scores[ability]);
      const ac = DerivedStats.calculateArmorClass({
        armor,
        dexterityModifier: abilityModifier('dex'),
        constitutionModifier: abilityModifier('con'),
        wisdomModifier: abilityModifier('wis'),
        classes: context.classes.map(entry => entry.value),
        shieldEquipped,
      });
      const initiative = DerivedStats.initiative({
        dexterityModifier: abilityModifier('dex'),
        bonus: context.initiativeBonus,
      });
      const perception = DerivedStats.passivePerception({
        wisdomModifier: abilityModifier('wis'),
        proficiencyBonus: context.proficiencyBonus,
        proficient: !!data.skills?.percezione,
        expertise: context.passivePerceptionExpertise,
        bonus: context.passivePerceptionBonus,
      });

      container.innerHTML = `
        <div class="card derived-stats-card">
          <div class="derived-stats-heading">
            <h3 class="card-title">Valori derivati</h3>
            <span class="derived-stats-sub">dal personaggio e dall'equipaggiamento</span>
          </div>
          <div class="derived-stats-grid">
            ${renderValue('Classe Armatura', ac.value, ac.formula)}
            ${renderValue('Iniziativa', initiative.value, initiative.formula)}
            ${renderValue('Percezione passiva', perception.value, perception.formula)}
          </div>
        </div>`;
    } catch (error) {
      container.innerHTML = `
        <div class="card derived-stats-card">
          <h3 class="card-title">Valori derivati</h3>
          <p class="error">${escapeHtml(error.message)}</p>
        </div>`;
    }
  }

  function renderValue(label, value, formula) {
    return `<div class="derived-stat">
      <span>${escapeHtml(label)}</span>
      <strong>${value >= 0 ? value : `−${Math.abs(value)}`}</strong>
      <small>${escapeHtml(formula)}</small>
    </div>`;
  }

  return { mount };
})();
