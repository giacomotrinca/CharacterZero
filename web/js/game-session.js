const GameSessionWidget = (() => {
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

  const EMPTY_STATE = {
    hp_current: 0,
    hp_max: 0,
    temp_hp: 0,
    exhaustion: 0,
    inspiration: false,
    conditions: [],
    notes: '',
    roll_log: [],
  };

  let mounted = null;
  let currentRollLog = [];
  let currentCombat = null;

  function render(container, sheetId, sessions) {
    const active = sessions.find(session => session.ended_at === null);
    const history = sessions.filter(session => session.ended_at !== null);
    currentCombat = active?.state?.combat || null;
    currentRollLog = active && Array.isArray(active.state?.roll_log)
      ? active.state.roll_log.slice()
      : [];
    const historyMarkup = history.length
      ? `<details class="game-session-history">
          <summary>Sessioni concluse (${history.length})</summary>
          <ul>${history.map(session => `
            <li>
              <strong>${escapeHtml(session.title)}</strong>
              <span>${escapeHtml(fmtDate(session.started_at))}</span>
            </li>`).join('')}
          </ul>
        </details>`
      : '';

    if (!active) {
      container.innerHTML = `
        <div class="game-session-heading">
          <div>
            <h3 class="card-title">Stato di gioco</h3>
            <p class="muted">Tieni traccia della partita senza modificare la scheda.</p>
          </div>
          <span class="game-session-badge">In pausa</span>
        </div>
        <div class="game-session-start-row">
          <div class="field">
            <label for="game-session-title">Titolo sessione</label>
            <input id="game-session-title" type="text" maxlength="120" value="Sessione">
          </div>
          <button id="game-session-start" type="button">Avvia sessione</button>
        </div>
        ${historyMarkup}
        <p id="game-session-status" class="game-session-status" role="status" aria-live="polite"></p>`;

      container.querySelector('#game-session-start').addEventListener('click', async event => {
        const button = event.currentTarget;
        const title = container.querySelector('#game-session-title').value.trim();
        button.disabled = true;
        setStatus(container, '');
        try {
          await api.startGameSession(sheetId, { title });
          await refresh(container, sheetId);
        } catch (error) {
          setStatus(container, error.message, true);
          button.disabled = false;
        }
      });
      return;
    }

    const state = { ...EMPTY_STATE, ...active.state };
    const selectedConditions = new Set(state.conditions || []);
    container.innerHTML = `
      <div class="game-session-heading">
        <div>
          <h3 class="card-title">Stato di gioco</h3>
          <p class="muted">Sessione avviata ${escapeHtml(fmtDate(active.started_at))}</p>
        </div>
        <span class="game-session-badge active">In corso</span>
      </div>
      <form id="game-session-form" novalidate>
        <div class="field">
          <label for="game-session-active-title">Titolo sessione</label>
          <input id="game-session-active-title" type="text" maxlength="120"
                 value="${escapeHtml(active.title)}">
        </div>
        <div class="game-session-grid">
          <div class="field">
            <label for="game-hp-current">Punti ferita attuali</label>
            <input id="game-hp-current" type="number" min="0" max="1000000"
                   value="${state.hp_current}" required>
          </div>
          <div class="field">
            <label for="game-hp-max">Punti ferita massimi</label>
            <input id="game-hp-max" type="number" min="0" max="1000000"
                   value="${state.hp_max}" required>
          </div>
          <div class="field">
            <label for="game-temp-hp">Punti ferita temporanei</label>
            <input id="game-temp-hp" type="number" min="0" max="1000000"
                   value="${state.temp_hp}" required>
          </div>
          <div class="field">
            <label for="game-exhaustion">Livello di esaurimento</label>
            <select id="game-exhaustion">
              ${Array.from({ length: 7 }, (_, level) => `
                <option value="${level}" ${Number(state.exhaustion) === level ? 'selected' : ''}>
                  ${level === 0 ? 'Nessuno' : level}
                </option>`).join('')}
            </select>
          </div>
          <label class="game-session-toggle" for="game-inspiration">
            <input id="game-inspiration" type="checkbox" ${state.inspiration ? 'checked' : ''}>
            <span>Ispirazione</span>
          </label>
        </div>
      <fieldset class="game-conditions">
          <legend>Condizioni</legend>
          <div class="game-condition-grid">
            ${CONDITIONS.map(([value, label]) => `
              <label class="game-session-toggle" for="game-condition-${value}">
                <input id="game-condition-${value}" type="checkbox" value="${value}"
                       ${selectedConditions.has(value) ? 'checked' : ''}>
                <span>${label}</span>
              </label>`).join('')}
          </div>
        </fieldset>
      <div class="field">
        <label for="game-notes">Note della sessione</label>
        <textarea id="game-notes" maxlength="2000" rows="3">${escapeHtml(state.notes || '')}</textarea>
      </div>
      ${renderRollLog(state.roll_log)}
      <p id="game-session-status" class="game-session-status" role="status" aria-live="polite"></p>
        <div class="game-session-actions">
          <button id="game-session-save" type="submit">Salva stato</button>
          <button id="game-session-end" class="ghost" type="button">Termina sessione</button>
        </div>
      </form>
      ${historyMarkup}`;

    container.querySelector('#game-session-form').addEventListener('submit', async event => {
      event.preventDefault();
      const saveButton = container.querySelector('#game-session-save');
      const nextState = {
        hp_current: numberValue(container, '#game-hp-current'),
        hp_max: numberValue(container, '#game-hp-max'),
        temp_hp: numberValue(container, '#game-temp-hp'),
        exhaustion: numberValue(container, '#game-exhaustion'),
        inspiration: container.querySelector('#game-inspiration').checked,
        conditions: CONDITIONS
          .filter(([value]) => container.querySelector(`#game-condition-${value}`).checked)
          .map(([value]) => value),
        notes: container.querySelector('#game-notes').value,
        roll_log: currentRollLog,
        combat: syncOwnerCombat(currentCombat, {
          hp_current: numberValue(container, '#game-hp-current'),
          hp_max: numberValue(container, '#game-hp-max'),
          conditions: CONDITIONS
            .filter(([value]) => container.querySelector(`#game-condition-${value}`).checked)
            .map(([value]) => value),
        }),
      };
      if (['hp_current', 'hp_max', 'temp_hp', 'exhaustion']
        .some(field => nextState[field] === null)) {
        setStatus(container, 'Inserisci valori numerici validi.', true);
        return;
      }

      saveButton.disabled = true;
      setStatus(container, '');
      try {
        currentCombat = nextState.combat;
        await api.updateGameSession(sheetId, active.id, {
          title: container.querySelector('#game-session-active-title').value.trim(),
          state: nextState,
        });
        await refresh(container, sheetId);
        setStatus(container, 'Stato salvato.');
      } catch (error) {
        setStatus(container, error.message, true);
        saveButton.disabled = false;
      }
    });

    container.querySelector('#game-session-end').addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      setStatus(container, '');
      try {
        await api.endGameSession(sheetId, active.id);
        await refresh(container, sheetId);
      } catch (error) {
        setStatus(container, error.message, true);
        button.disabled = false;
      }
    });
  }

  function numberValue(container, selector) {
    const raw = container.querySelector(selector).value.trim();
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : null;
  }

  function renderRollLog(rollLog) {
    const entries = Array.isArray(rollLog) ? rollLog.slice().reverse() : [];
    if (!entries.length) return '';
    return `
      <details id="game-roll-history" class="game-session-history game-roll-history" open>
        <summary>Registro tiri (${entries.length})</summary>
        <ul>${entries.slice(0, 10).map(entry => `
          <li>
            <strong>${escapeHtml(entry.label)} · ${entry.total}</strong>
            <span>${escapeHtml(fmtDate(entry.timestamp))}</span>
          </li>`).join('')}
        </ul>
      </details>`;
  }

  function setStatus(container, message, isError = false) {
    const status = container.querySelector('#game-session-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  async function refresh(container, sheetId) {
    const sessions = await api.gameSessions(sheetId);
    UI.preserveScroll(() => render(container, sheetId, sessions));
    window.dispatchEvent(new CustomEvent('cz:game-session-changed', {
      detail: { sheetId },
    }));
  }

  async function mount(container, sheetId) {
    if (!container) return;
    mounted = { container, sheetId };
    container.innerHTML = `
      <h3 class="card-title">Stato di gioco</h3>
      <p class="muted">Caricamento sessioni…</p>`;
    try {
      await refresh(container, sheetId);
    } catch (error) {
      container.innerHTML = `
        <h3 class="card-title">Stato di gioco</h3>
        <p class="error">${escapeHtml(error.message)}</p>`;
    }
  }

  async function appendRoll(sheetId, roll) {
    const sessions = await api.gameSessions(sheetId);
    const active = sessions.find(session => session.ended_at === null);
    if (!active) return false;
    const rollLog = Array.isArray(active.state?.roll_log)
      ? active.state.roll_log.slice()
      : [];
    rollLog.push(roll);
    const savedRollLog = rollLog.slice(-50);
    const state = { ...active.state, roll_log: savedRollLog };
    await api.updateGameSession(sheetId, active.id, { state });
    if (mounted?.sheetId === sheetId) {
      currentRollLog = savedRollLog;
      const currentLog = mounted.container.querySelector('#game-roll-history');
      const markup = renderRollLog(currentRollLog);
      if (currentLog) {
        currentLog.outerHTML = markup;
      } else {
        mounted.container.querySelector('#game-session-status')
          ?.insertAdjacentHTML('beforebegin', markup);
      }
    }
    return true;
  }

  async function getActiveSession(sheetId) {
    const sessions = await api.gameSessions(sheetId);
    return sessions.find(session => session.ended_at === null) || null;
  }

  async function updateState(sheetId, updates) {
    const active = await getActiveSession(sheetId);
    if (!active) throw new Error('Avvia una sessione prima di modificare lo stato di gioco.');
    const state = { ...active.state, ...updates };
    await api.updateGameSession(sheetId, active.id, { state });
    currentCombat = state.combat || null;
    currentRollLog = Array.isArray(state.roll_log) ? state.roll_log.slice() : [];
    if (mounted?.sheetId === sheetId) syncRuntimeForm(state);
    return state;
  }

  function syncOwnerCombat(combat, state) {
    if (!combat || !Array.isArray(combat.participants)) return combat;
    const conditions = Array.isArray(state.conditions) ? state.conditions : [];
    return {
      ...combat,
      participants: combat.participants.map(participant => {
        if (!participant.is_owner) return participant;
        const existing = new Map(
          (participant.conditions || []).map(condition => [condition.name, condition]),
        );
        return {
          ...participant,
          hp_current: state.hp_current,
          hp_max: state.hp_max,
          conditions: conditions.map(name => ({
            name,
            remaining_turns: existing.get(name)?.remaining_turns ?? null,
          })),
        };
      }),
    };
  }

  function syncRuntimeForm(state) {
    const container = mounted?.container;
    if (!container) return;
    const hpCurrent = container.querySelector('#game-hp-current');
    const hpMax = container.querySelector('#game-hp-max');
    const conditions = new Set(state.conditions || []);
    if (hpCurrent) hpCurrent.value = state.hp_current;
    if (hpMax) hpMax.value = state.hp_max;
    for (const [condition] of CONDITIONS) {
      const checkbox = container.querySelector(`#game-condition-${condition}`);
      if (checkbox) checkbox.checked = conditions.has(condition);
    }
  }

  return { mount, appendRoll, getActiveSession, updateState };
})();
