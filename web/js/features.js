/**
 * FeaturesCache — carica web/data/features.json e fornisce helper per i privilegi.
 * Usato da sheet.js per renderizzare la sezione "Privilegi".
 */
const FeaturesCache = (() => {
  const CACHE_KEY = 'cz_features';
  const VERSION = 7;
  let _data = null;

  async function load() {
    if (_data) return _data;
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed.__v === VERSION) { _data = parsed; return _data; }
      } catch (_) {}
    }
    const res = await fetch('/data/features.json?v=7');
    if (!res.ok) throw new Error('Impossibile caricare features.json');
    _data = await res.json();
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(_data)); } catch (_) {}
    return _data;
  }

  /** Ritorna i privilegi di una classe per un certo livello massimo. */
  function classFeatures(classValue, maxLevel) {
    if (!_data) return [];
    const all = _data.class_features?.[classValue] || [];
    return all.filter(f => f.level <= maxLevel);
  }

  function _exactFeatureKey(section, name) {
    const entries = _data?.[section];
    if (!entries || !name) return null;
    if (Object.hasOwn(entries, name)) return name;
    const lower = String(name).toLowerCase();
    return Object.keys(entries).find(key => key.toLowerCase() === lower) || null;
  }

  function _aliasedFeatureKey(section, name) {
    return _data?.aliases?.[section]?.[name] || _exactFeatureKey(section, name);
  }

  /** Ritorna i privilegi di una sottoclasse per un certo livello massimo. */
  function subclassFeatures(subclassName, maxLevel) {
    if (!_data || !subclassName) return [];
    const key = _exactFeatureKey('subclass_features', subclassName);
    if (!key) return [];
    const all = _data.subclass_features?.[key] || [];
    return all.filter(f => f.level <= maxLevel);
  }

  /** Ritorna i tratti razziali per una razza. */
  function raceFeatures(raceName) {
    if (!_data || !raceName) return [];
    const key = _aliasedFeatureKey('race_features', raceName);
    return _data.race_features?.[key] || [];
  }

  /** Ritorna i privilegi di un background. */
  function backgroundFeatures(bgName) {
    if (!_data || !bgName) return [];
    const key = _aliasedFeatureKey('background_features', bgName);
    return _data.background_features?.[key] || [];
  }

  return { load, classFeatures, subclassFeatures, raceFeatures, backgroundFeatures };
})();
