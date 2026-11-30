const CombatRules = (() => {
  function sortParticipants(participants) {
    return participants.slice().sort((left, right) => {
      if (!!left.initiative_rolled !== !!right.initiative_rolled) {
        return left.initiative_rolled ? -1 : 1;
      }
      if (left.initiative !== right.initiative) {
        return right.initiative - left.initiative;
      }
      if (left.dex_modifier !== right.dex_modifier) {
        return right.dex_modifier - left.dex_modifier;
      }
      const byName = String(left.name).localeCompare(String(right.name), 'it');
      return byName || String(left.id).localeCompare(String(right.id));
    });
  }

  function setInitiative(combat, participantId, initiative) {
    if (!Number.isInteger(initiative) || initiative < -100 || initiative > 150) {
      throw new RangeError('Initiative must be an integer from -100 to 150');
    }
    let found = false;
    const participants = combat.participants.map(participant => {
      if (participant.id !== participantId) return { ...participant };
      found = true;
      return { ...participant, initiative, initiative_rolled: true };
    });
    if (!found) throw new RangeError('Combat participant not found');
    const sorted = sortParticipants(participants);
    const currentExists = sorted.some(participant => participant.id === combat.current_id);
    const allRolled = sorted.length > 0
      && sorted.every(participant => participant.initiative_rolled);
    const currentId = currentExists
      ? combat.current_id
      : allRolled ? sorted[0].id : null;
    return { ...combat, participants: sorted, current_id: currentId };
  }

  function canAdvance(combat) {
    return combat.participants.length > 0
      && combat.participants.every(participant => participant.initiative_rolled);
  }

  function advanceTurn(combat) {
    if (!canAdvance(combat)) {
      throw new Error('Roll initiative for every participant before advancing turns');
    }
    const participants = sortParticipants(combat.participants)
      .map(participant => ({
        ...participant,
        conditions: (participant.conditions || []).flatMap(condition => {
          if (condition.remaining_turns === null) return [{ ...condition }];
          if (condition.remaining_turns > 1) {
            return [{ ...condition, remaining_turns: condition.remaining_turns - 1 }];
          }
          return [];
        }),
      }));
    const currentIndex = participants.findIndex(
      participant => participant.id === combat.current_id,
    );
    const index = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex = (index + 1) % participants.length;
    const wrapped = nextIndex === 0;
    return {
      ...combat,
      participants,
      round: combat.round + (wrapped ? 1 : 0),
      current_id: participants[nextIndex].id,
    };
  }

  return { sortParticipants, setInitiative, canAdvance, advanceTurn };
})();
