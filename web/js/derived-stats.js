const DerivedStats = (() => {
  function calculateArmorClass({
    armor, dexterityModifier, constitutionModifier, wisdomModifier,
    classes = [], shieldEquipped = false,
  }) {
    let value;
    let formula;
    if (armor) {
      const dexterityBonus = armor.dexterity_bonus === 'full'
        ? dexterityModifier
        : armor.dexterity_bonus === 'max_2'
          ? Math.min(dexterityModifier, 2)
          : armor.dexterity_bonus === 'none' ? 0 : null;
      if (dexterityBonus === null || !Number.isInteger(armor.ac_base)) {
        throw new TypeError('Armor catalog entry is invalid');
      }
      value = armor.ac_base + dexterityBonus;
      formula = `${armor.name}: ${armor.ac_base}`
        + (dexterityBonus ? ` ${dexterityBonus >= 0 ? '+' : '−'} ${Math.abs(dexterityBonus)} DES` : '');
    } else {
      value = 10 + dexterityModifier;
      formula = `Senza armatura: 10 ${dexterityModifier >= 0 ? '+' : '−'} ${Math.abs(dexterityModifier)} DES`;
      if (classes.includes('barbaro')) {
        const barbarianAC = 10 + dexterityModifier + constitutionModifier;
        if (barbarianAC > value) {
          value = barbarianAC;
          formula = 'Difesa senza armatura (Barbaro): 10 + DES + COS';
        }
      }
      if (!shieldEquipped && classes.includes('monaco')) {
        const monkAC = 10 + dexterityModifier + wisdomModifier;
        if (monkAC > value) {
          value = monkAC;
          formula = 'Difesa senza armatura (Monaco): 10 + DES + SAG';
        }
      }
    }

    if (shieldEquipped) {
      value += 2;
      formula += ' + 2 scudo';
    }
    return { value, formula };
  }

  function initiative({ dexterityModifier, bonus = 0 }) {
    return {
      value: dexterityModifier + bonus,
      formula: `DES ${format(dexterityModifier)}`
        + (bonus ? ` + bonus ${format(bonus)}` : ''),
    };
  }

  function passivePerception({
    wisdomModifier,
    proficiencyBonus,
    proficient,
    expertise = false,
    bonus = 0,
  }) {
    const proficiency = proficient
      ? proficiencyBonus * (expertise ? 2 : 1)
      : 0;
    return {
      value: 10 + wisdomModifier + proficiency + bonus,
      formula: `10 + SAG ${format(wisdomModifier)}`
        + (proficiency ? ` + competenza ${format(proficiency)}` : '')
        + (bonus ? ` + bonus ${format(bonus)}` : ''),
    };
  }

  function format(value) {
    return `${value >= 0 ? '+' : '−'}${Math.abs(value)}`;
  }

  return { calculateArmorClass, initiative, passivePerception };
})();
