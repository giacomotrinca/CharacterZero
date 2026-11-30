const EquipmentRules = (() => {
  const ABILITIES = new Set(['str', 'dex', 'con', 'int', 'wis', 'cha']);

  function abilityModifier(score) {
    if (!Number.isInteger(score) || score < 1 || score > 30) {
      throw new RangeError('Ability score must be an integer from 1 to 30');
    }
    return Math.floor((score - 10) / 2);
  }

  function abilityChoices(weapon) {
    if (weapon.properties?.includes('accurata')) return ['str', 'dex'];
    if (weapon.category?.endsWith('_ranged')) return ['dex'];
    return ['str'];
  }

  function isProficient(weapon, proficiencySets = []) {
    if (!weapon?.id || !Array.isArray(proficiencySets)) return false;
    const category = weapon.category?.startsWith('simple_') ? 'simple' : 'martial';
    return proficiencySets.some(proficiencies =>
      proficiencies?.categories?.includes(category)
      || proficiencies?.weapons?.includes(weapon.id),
    );
  }

  function checkedAbilityModifier(weapon, ability, score) {
    if (!ABILITIES.has(ability) || !abilityChoices(weapon).includes(ability)) {
      throw new TypeError(`Invalid ability '${ability}' for ${weapon?.name || 'weapon'}`);
    }
    return abilityModifier(score);
  }

  function checkedBonus(value, field) {
    const bonus = value ?? 0;
    if (!Number.isInteger(bonus) || bonus < -20 || bonus > 20) {
      throw new RangeError(`${field} must be an integer from -20 to 20`);
    }
    return bonus;
  }

  function calculateAttackBonus({
    weapon, ability, score, proficiencyBonus, proficient, magicBonus = 0,
  }) {
    const abilityMod = checkedAbilityModifier(weapon, ability, score);
    const proficiency = proficient ? checkedBonus(proficiencyBonus, 'Proficiency bonus') : 0;
    const magic = checkedBonus(magicBonus, 'Magic bonus');
    return {
      abilityModifier: abilityMod,
      proficiencyBonus: proficiency,
      magicBonus: magic,
      total: abilityMod + proficiency + magic,
    };
  }

  function calculateDamageBonus({
    weapon, ability, score, magicBonus = 0, flatBonus = 0,
  }) {
    const abilityMod = checkedAbilityModifier(weapon, ability, score);
    const magic = checkedBonus(magicBonus, 'Magic bonus');
    const flat = checkedBonus(flatBonus, 'Damage bonus');
    return {
      abilityModifier: abilityMod,
      magicBonus: magic,
      flatBonus: flat,
      total: abilityMod + magic + flat,
    };
  }

  function damageDice(weapon, twoHanded = false) {
    if (
      twoHanded
      && weapon.properties?.includes('versatile')
      && weapon.versatile_damage
    ) {
      return weapon.versatile_damage;
    }
    return weapon.damage_dice;
  }

  function rollDice(expression, random = Math.random) {
    if (typeof expression !== 'string') {
      throw new TypeError('Damage dice expression must be a string');
    }
    const fixed = expression.match(/^([1-9]\d*)$/);
    if (fixed) {
      const total = Number(fixed[1]);
      if (!Number.isSafeInteger(total) || total > 10000) {
        throw new RangeError('Fixed damage is out of range');
      }
      return { rolls: [], total };
    }

    const dice = expression.match(/^([1-9]\d*)d([1-9]\d*)$/i);
    if (!dice) throw new TypeError('Invalid damage dice expression');
    const count = Number(dice[1]);
    const sides = Number(dice[2]);
    if (count > 100 || sides > 100) {
      throw new RangeError('Damage dice expression is out of range');
    }

    const rolls = [];
    for (let index = 0; index < count; index += 1) {
      const value = random();
      if (!Number.isFinite(value) || value < 0 || value >= 1) {
        throw new RangeError('Random source must return a value in [0, 1)');
      }
      rolls.push(Math.floor(value * sides) + 1);
    }
    return { rolls, total: rolls.reduce((sum, roll) => sum + roll, 0) };
  }

  function rollD20(random = Math.random) {
    const result = rollDice('1d20', random);
    return result.rolls[0];
  }

  function rollCheck(modifier, mode = 'normal', random = Math.random) {
    if (!['normal', 'advantage', 'disadvantage'].includes(mode)) {
      throw new TypeError('Invalid d20 roll mode');
    }
    if (!Number.isInteger(modifier) || modifier < -100 || modifier > 100) {
      throw new RangeError('Roll modifier must be an integer from -100 to 100');
    }
    const fixedModifier = modifier;
    const count = mode === 'normal' ? 1 : 2;
    const rolls = Array.from({ length: count }, () => rollD20(random));
    const kept = mode === 'advantage'
      ? Math.max(...rolls)
      : mode === 'disadvantage' ? Math.min(...rolls) : rolls[0];
    return {
      rolls,
      kept,
      modifier: fixedModifier,
      total: kept + fixedModifier,
      mode,
    };
  }

  return {
    abilityModifier,
    abilityChoices,
    isProficient,
    calculateAttackBonus,
    calculateDamageBonus,
    damageDice,
    rollDice,
    rollD20,
    rollCheck,
  };
})();
