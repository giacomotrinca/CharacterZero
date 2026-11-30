const CombatWidget = (() => {
  const CONDITIONS = [
    ['blinded', 'Accecato'],
    ['charmed', 'Affascinato'],
    ['deafened', 'Assordato'],
    ['frightened', 'Spaventato'],
    ['grappled', 'Afferrato'],
    ['incapacitated', 'Incapacitato'],
    ['invisible', 'Invisibile'],
    ['paralyzed', 'Paralizzato'],
    ['petrified', 'Pietrificato'],
    ['poisoned', 'Avvelenato'],
    ['prone', 'Prono'],
    ['restrained', 'Trattenuto'],
    ['stunned', 'Stordito'],
    ['unconscious', 'Incosciente'],
  ];

  let mounted = null;
  let actorSequence = 0;
  let actionBusy = false;

  window.addEventListener('cz:game-session-changed', event => {
    if (mounted && mounted.sheet.id === event.detail?.sheetId) refresh();
  });

  async function mount(container, sheet) {
    if (!container) return;
    mounted = { container, sheet };
    await refresh();
  }

  async function refresh() {
    if (!mounted) return;
    try {
      const session = await GameSessionWidget.getActiveSession(mounted.sheet.id);
      render(mounted.container, mounted.sheet, session);
    } catch (error) {
      mounted.container.innerHTML = `<div class="card combat-card">
        <h3 class="card-title">Combattimento</h3>
        <p class="error">${escapeHtml(error.message)}</p>
      </div>`;
    }
  }

  function render(container, sheet, session) {
    if (!session) {
      container.onclick = null;
      container.innerHTML = `<div class="card combat-card">
        <h3 class="card-title">Combattimento</h3>
        <p class="muted">Avvia una sessione di gioco per preparare un incontro.</p>
      </div>`;
      return;
    }

    const combat = session.state?.combat || null;
    if (!combat) {
      container.onclick = null;
      container.innerHTML = `<div class="card combat-card">
        <div class="combat-heading">
          <div>
            <h3 class="card-title">Tracker combattimento</h3>
            <p class="muted">Gestisci iniziativa, turni, PF e condizioni nell'incontro.</p>
          </div>
          <button type="button" id="combat-start">Prepara incontro</button>
        </div>
        <p class="combat-status" id="combat-status" role="status" aria-live="polite"></p>
      </div>`;
      container.querySelector('#combat-start').addEventListener('click', async event => {
        event.currentTarget.disabled = true;
        try {
          const current = await GameSessionWidget.getActiveSession(sheet.id);
          if (!current) throw new Error('Avvia una sessione prima dell’incontro.');
          const context = EquipmentWidget.contextFor(sheet);
          const dexterityModifier = EquipmentRules.abilityModifier(context.scores.dex);
          const initiative = DerivedStats.initiative({
            dexterityModifier,
            bonus: context.initiativeBonus,
          });
          const owner = {
            id: 'player',
            name: sheet.name,
            initiative: 0,
            initiative_modifier: initiative.value,
            dex_modifier: dexterityModifier,
            initiative_rolled: false,
            is_owner: true,
            hp_current: current.state.hp_current || 0,
            hp_max: current.state.hp_max || 0,
            conditions: (current.state.conditions || []).map(name => ({
              name,
              remaining_turns: null,
            })),
          };
          await persist(sheet.id, { round: 1, current_id: null, participants: [owner] });
        } catch (error) {
          showStatus(container, error.message, true);
          event.currentTarget.disabled = false;
        }
      });
      return;
    }

    const order = CombatRules.sortParticipants(combat.participants);
    const current = order.find(participant => participant.id === combat.current_id);
    container.innerHTML = `
      <div class="card combat-card">
        <div class="combat-heading">
          <div>
            <h3 class="card-title">Combattimento</h3>
            <p class="muted">Round <strong id="combat-round">${combat.round}</strong>
              ${current ? `· Turno di <strong id="combat-current">${escapeHtml(current.name)}</strong>` : '· Tira iniziativa per tutti'}
            </p>
          </div>
          <div class="combat-heading-actions">
            <button type="button" class="ghost" id="combat-end">Termina incontro</button>
            <button type="button" id="combat-next" ${!CombatRules.canAdvance(combat) ? 'disabled' : ''}>
              Prossimo turno
            </button>
          </div>
        </div>
        <div class="combat-participants">
          ${order.map(participant => renderParticipant(participant, participant.id === combat.current_id)).join('')}
        </div>
        <div class="combat-add-row">
          <label>Nome partecipante
            <input id="combat-add-name" type="text" maxlength="120" placeholder="Es. Goblin">
          </label>
          <label>Mod. DES
            <input id="combat-add-dex-modifier" type="number" min="-20" max="20" value="0">
          </label>
          <label>Mod. iniziativa
            <input id="combat-add-initiative-modifier" type="number" min="-20" max="20" value="0">
          </label>
          <label>PF attuali
            <input id="combat-add-hp-current" type="number" min="0" max="1000000" value="1">
          </label>
          <label>PF massimi
            <input id="combat-add-hp-max" type="number" min="1" max="1000000" value="1">
          </label>
          <button type="button" class="ghost" id="combat-add-participant">Aggiungi</button>
        </div>
        <p class="combat-status" id="combat-status" role="status" aria-live="polite"></p>
        <div class="combat-footer">
          <button type="button" class="ghost" id="combat-save">
            Salva combattimento
          </button>
          <button type="button" class="danger ghost" id="combat-end-session">
            Elimina incontro
          </button>
          <span class="muted">Le condizioni con turni rimanenti decadono alla fine del turno del partecipante.</span>
        </div>
      </div>`;

    container.onclick = async event => {
      const button = event.target.closest('button[data-action], button[id^="combat-"]');
      if (!button || actionBusy) return;
      actionBusy = true;
      button.disabled = true;
      try {
        const latest = await GameSessionWidget.getActiveSession(sheet.id);
        if (!latest?.state?.combat) throw new Error('Incontro non più attivo.');
        let next = readCombatFromDom(container, latest.state.combat);

        if (button.id === 'combat-add-participant') {
          const name = container.querySelector('#combat-add-name').value.trim();
          if (!name) throw new Error('Inserisci il nome del partecipante.');
          const dexterityModifier = readInteger(
            container.querySelector('#combat-add-dex-modifier'), 'Modificatore DES', -20, 20,
          );
          const initiativeModifier = readInteger(
            container.querySelector('#combat-add-initiative-modifier'), 'Modificatore iniziativa', -20, 20,
          );
          const hpCurrent = readInteger(
            container.querySelector('#combat-add-hp-current'), 'PF attuali', 0, 1_000_000,
          );
          const hpMax = readInteger(
            container.querySelector('#combat-add-hp-max'), 'PF massimi', 1, 1_000_000,
          );
          if (hpCurrent > hpMax) throw new Error('I PF attuali non possono superare i PF massimi.');
          next.participants.push({
            id: `actor-${Date.now()}-${++actorSequence}`,
            name,
            initiative: 0,
            initiative_modifier: initiativeModifier,
            dex_modifier: dexterityModifier,
            initiative_rolled: false,
            is_owner: false,
            hp_current: hpCurrent,
            hp_max: hpMax,
            conditions: [],
          });
          next.current_id = next.participants.some(participant => participant.id === next.current_id)
            ? next.current_id
            : null;
          await persist(sheet.id, next);
          return;
        }

        if (button.id === 'combat-next') {
          next = CombatRules.advanceTurn(next);
          await persist(sheet.id, next);
          return;
        }
        if (button.id === 'combat-end' || button.id === 'combat-end-session') {
          await persist(sheet.id, null);
          return;
        }
        if (button.dataset.action === 'roll-initiative') {
          const participantId = button.closest('.combat-participant').dataset.id;
          const participant = next.participants.find(actor => actor.id === participantId);
          if (!participant) throw new Error('Partecipante non trovato.');
          const result = EquipmentRules.rollCheck(participant.initiative_modifier, 'normal');
          next = CombatRules.setInitiative(next, participantId, result.total);
          await persist(sheet.id, next);
          await GameSessionWidget.appendRoll(sheet.id, {
            timestamp: new Date().toISOString(),
            label: `Iniziativa · ${participant.name}`,
            kind: 'initiative',
            expression: 'd20',
            rolls: result.rolls,
            kept: result.kept,
            modifier: result.modifier,
            total: result.total,
            mode: result.mode,
          });
          return;
        }
        if (button.dataset.action === 'add-condition') {
          const row = button.closest('.combat-participant');
          const participant = next.participants.find(actor => actor.id === row.dataset.id);
          if (!participant) throw new Error('Partecipante non trovato.');
          const name = row.querySelector('[data-field="condition"]').value;
          const turns = readInteger(
            row.querySelector('[data-field="condition-turns"]'), 'Durata condizione', 0, 100,
          );
          if (!name) throw new Error('Seleziona una condizione.');
          if (participant.conditions.some(condition => condition.name === name)) {
            throw new Error('Il partecipante ha già questa condizione.');
          }
          participant.conditions.push({
            name,
            remaining_turns: turns === 0 ? null : turns,
          });
          await persist(sheet.id, next);
          return;
        }
        if (button.dataset.action === 'remove-condition') {
          const row = button.closest('.combat-participant');
          const participant = next.participants.find(actor => actor.id === row.dataset.id);
          participant.conditions.splice(Number(button.dataset.index), 1);
          await persist(sheet.id, next);
          return;
        }
        if (button.dataset.action === 'remove-participant') {
          const row = button.closest('.combat-participant');
          next.participants = next.participants.filter(actor => actor.id !== row.dataset.id);
          if (!next.participants.some(actor => actor.id === next.current_id)) {
            next.current_id = CombatRules.canAdvance(next)
              ? CombatRules.sortParticipants(next.participants)[0]?.id || null
              : null;
          }
          await persist(sheet.id, next);
          return;
        }
        if (button.id === 'combat-save') {
          await persist(sheet.id, next);
        }
      } catch (error) {
        showStatus(container, error.message, true);
      } finally {
        actionBusy = false;
        if (button.isConnected) button.disabled = false;
      }
    };
  }

  function renderParticipant(participant, isCurrent) {
    const conditions = participant.conditions || [];
    return `<article class="combat-participant${isCurrent ? ' current' : ''}" data-id="${escapeHtml(participant.id)}">
      <div class="combat-participant-heading">
        <div>
          <strong>${escapeHtml(participant.name)}</strong>
          ${participant.is_owner ? '<span class="combat-owner-tag">Scheda corrente</span>' : ''}
          <span class="combat-initiative">
            ${participant.initiative_rolled
              ? `Iniziativa ${formatModifier(participant.initiative)}`
              : 'Iniziativa da tirare'}
          </span>
        </div>
        <div class="combat-participant-actions">
          <button type="button" class="ghost" data-action="roll-initiative">
            ${participant.initiative_rolled ? 'Ritira iniziativa' : 'Tira iniziativa'}
          </button>
          ${participant.is_owner ? '' : '<button type="button" class="danger ghost" data-action="remove-participant">Rimuovi</button>'}
        </div>
      </div>
      <div class="combat-hp-fields">
        <label>PF attuali
          <input type="number" min="0" max="1000000" data-field="hp_current" value="${participant.hp_current}">
        </label>
        <label>PF massimi
          <input type="number" min="0" max="1000000" data-field="hp_max" value="${participant.hp_max}">
        </label>
      </div>
      <div class="combat-conditions">
        ${conditions.map((condition, index) => `
          <span class="combat-condition">
            ${escapeHtml(conditionLabel(condition.name))}
            ${condition.remaining_turns === null ? '' : ` · ${condition.remaining_turns} turni`}
            <button type="button" data-action="remove-condition" data-index="${index}" aria-label="Rimuovi condizione">×</button>
          </span>`).join('')}
      </div>
      <div class="combat-condition-add">
        <select data-field="condition" aria-label="Condizione">
          <option value="">Aggiungi condizione…</option>
          ${CONDITIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
        </select>
        <label>Turni (0 = permanente)
          <input type="number" min="0" max="100" data-field="condition-turns" value="0">
        </label>
        <button type="button" class="ghost" data-action="add-condition">Applica</button>
      </div>
    </article>`;
  }

  function readCombatFromDom(container, original) {
    const participants = Array.from(
      container.querySelectorAll('.combat-participant'),
      row => {
        const participant = original.participants.find(actor => actor.id === row.dataset.id);
        if (!participant) throw new Error('Partecipante non trovato.');
        const hpCurrent = readInteger(row.querySelector('[data-field="hp_current"]'), 'PF attuali', 0, 1_000_000);
        const hpMax = readInteger(row.querySelector('[data-field="hp_max"]'), 'PF massimi', 0, 1_000_000);
        if (hpCurrent > hpMax) throw new Error('I PF attuali non possono superare i PF massimi.');
        return { ...participant, hp_current: hpCurrent, hp_max: hpMax };
      },
    );
    return { ...original, participants };
  }

  function syncOwnerState(combat) {
    const owner = combat.participants.find(participant => participant.is_owner);
    return owner
      ? {
          hp_current: owner.hp_current,
          hp_max: owner.hp_max,
          conditions: owner.conditions.map(condition => condition.name),
        }
      : {};
  }

  async function persist(sheetId, combat) {
    const updates = {
      combat,
      ...(combat ? syncOwnerState(combat) : {}),
    };
    await GameSessionWidget.updateState(sheetId, updates);
    await refresh();
  }

  async function refresh() {
    if (!mounted) return;
    const session = await GameSessionWidget.getActiveSession(mounted.sheet.id);
    render(mounted.container, mounted.sheet, session);
  }

  function readInteger(input, label, minimum, maximum) {
    const raw = input?.value.trim();
    const value = Number(raw);
    if (!raw || !Number.isInteger(value) || value < minimum || value > maximum) {
      throw new Error(`${label}: inserisci un intero tra ${minimum} e ${maximum}.`);
    }
    return value;
  }

  function conditionLabel(value) {
    return CONDITIONS.find(([key]) => key === value)?.[1] || value;
  }

  function formatModifier(value) {
    return `${value >= 0 ? '+' : ''}${value}`;
  }

  function showStatus(container, message, isError = false) {
    const status = container.querySelector('#combat-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  return { mount };
})();
