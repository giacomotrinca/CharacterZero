#include "domain/RandomCharacterGenerator.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <fstream>
#include <map>
#include <set>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace cz {

namespace {

constexpr std::array<const char*, 6> kAbilities{
    "str", "dex", "con", "int", "wis", "cha",
};

Json loadJson(const std::filesystem::path& path) {
    std::ifstream input(path);
    if (!input) throw std::runtime_error("Cannot open dataset: " + path.string());
    Json value = Json::parse(input, nullptr, false);
    if (value.is_discarded()) throw std::runtime_error("Invalid JSON dataset: " + path.string());
    return value;
}

std::string stringField(const Json& value, const char* field, std::string fallback = {}) {
    if (!value.is_object() || !value.contains(field) || !value[field].is_string()) {
        return fallback;
    }
    return value[field].get<std::string>();
}

int intField(const Json& value, const char* field, int fallback = 0) {
    if (!value.is_object() || !value.contains(field) || !value[field].is_number_integer()) {
        return fallback;
    }
    return value[field].get<int>();
}

int arrayInt(const Json& value, int index, int fallback = 0) {
    if (!value.is_array() || index < 0 || static_cast<std::size_t>(index) >= value.size()) {
        return fallback;
    }
    const auto& item = value[static_cast<std::size_t>(index)];
    return item.is_number_integer() ? item.get<int>() : fallback;
}

std::vector<std::string> stringArray(const Json& value) {
    std::vector<std::string> result;
    if (!value.is_array()) return result;
    for (const auto& item : value) {
        if (item.is_string()) result.push_back(item.get<std::string>());
    }
    return result;
}

Json randomElement(const Json& values, std::mt19937_64& random) {
    if (!values.is_array() || values.empty()) {
        throw std::runtime_error("Cannot choose from an empty dataset list");
    }
    std::uniform_int_distribution<std::size_t> pick(0, values.size() - 1);
    return values[pick(random)];
}

std::vector<std::string> randomChoices(const Json& choiceData,
                                       const std::vector<std::string>& allSkills,
                                       std::set<std::string>& alreadyChosen,
                                       std::mt19937_64& random) {
    if (!choiceData.is_object()) return {};

    const int count = intField(choiceData, "count");
    if (count <= 0) return {};

    std::vector<std::string> options;
    const auto& rawOptions = choiceData["options"];
    if (rawOptions.is_string() && rawOptions.get<std::string>() == "any") {
        options = allSkills;
    } else {
        options = stringArray(rawOptions);
    }

    options.erase(
        std::remove_if(options.begin(), options.end(), [&](const std::string& value) {
            return alreadyChosen.find(value) != alreadyChosen.end();
        }),
        options.end());
    std::shuffle(options.begin(), options.end(), random);
    if (options.size() < static_cast<std::size_t>(count)) {
        throw std::runtime_error("Dataset does not provide enough distinct skill choices");
    }

    options.resize(static_cast<std::size_t>(count));
    for (const auto& choice : options) alreadyChosen.insert(choice);
    return options;
}

std::string classNameEnglish(const std::string& classValue) {
    static const std::vector<std::pair<std::string, std::string>> names{
        {"barbaro", "Barbarian"}, {"bardo", "Bard"}, {"chierico", "Cleric"},
        {"druido", "Druid"}, {"guerriero", "Fighter"}, {"ladro", "Rogue"},
        {"mago", "Wizard"}, {"monaco", "Monk"}, {"paladino", "Paladin"},
        {"ranger", "Ranger"}, {"stregone", "Sorcerer"}, {"warlock", "Warlock"},
        {"artefice", "Artificer"},
    };
    const auto it = std::find_if(names.begin(), names.end(), [&](const auto& entry) {
        return entry.first == classValue;
    });
    return it == names.end() ? std::string{} : it->second;
}

Json spellcastingFor(const Json& classDef,
                     const std::string& subclassName,
                     int level,
                     std::string& spellListClass) {
    Json spellcasting = classDef.value("spellcasting", Json::object());
    spellListClass = classDef.value("value", std::string{});
    const auto baseCategory = stringField(spellcasting, "category");
    if (baseCategory != "martial" || subclassName.empty()) return spellcasting;

    for (const auto& subclass : classDef.value("subclasses", Json::array())) {
        if (stringField(subclass, "name") != subclassName || !subclass.contains("spellcasting")) {
            continue;
        }
        const Json subSpellcasting = subclass["spellcasting"];
        const int startLevel = intField(subSpellcasting, "start_level");
        if (startLevel > 0 && level < startLevel) return spellcasting;
        spellcasting = subSpellcasting;
        spellListClass = stringField(spellcasting, "spell_list_class", spellListClass);
        return spellcasting;
    }
    return spellcasting;
}

int maxSpellLevel(const Json& dnd,
                  const Json& spellcasting,
                  int level) {
    const std::string category = stringField(spellcasting, "category");
    const Json& slots = dnd["spell_slots"];
    if (category == "pact") {
        const auto& pact = slots["pact"];
        const int index = std::min(level, static_cast<int>(pact.size())) - 1;
        return index >= 0 ? intField(pact[static_cast<std::size_t>(index)], "slot_level") : 0;
    }

    std::string tableName;
    if (category == "full") tableName = "full_caster";
    else if (category == "half") tableName = "half_caster";
    else if (category == "third") tableName = "third_caster";
    else return 0;

    const Json& table = slots[tableName];
    const int index = std::min(level, static_cast<int>(table.size())) - 1;
    if (index < 0 || !table[static_cast<std::size_t>(index)].is_array()) return 0;

    int maximum = 0;
    const auto& row = table[static_cast<std::size_t>(index)];
    for (std::size_t slotLevel = 0; slotLevel < row.size(); ++slotLevel) {
        if (row[slotLevel].is_number_integer() && row[slotLevel].get<int>() > 0) {
            maximum = static_cast<int>(slotLevel) + 1;
        }
    }
    return maximum;
}

int statModifier(int score) {
    return static_cast<int>(std::floor((score - 10) / 2.0));
}

int preparedCount(const Json& spellcasting, int level, int abilityModifier) {
    const std::string formula = stringField(spellcasting, "prep_formula");
    int count = 0;
    if (formula == "wis_mod+level" || formula == "int_mod+level") {
        count = abilityModifier + level;
    } else if (formula == "cha_mod+level/2_floor" || formula == "cha_mod+level/2") {
        count = abilityModifier + level / 2;
    } else if (formula == "int_mod+level/2_ceil") {
        count = abilityModifier + (level + 1) / 2;
    } else if (formula == "int_mod+level/2" || formula == "wis_mod+level/2") {
        count = abilityModifier + level / 2;
    } else {
        count = abilityModifier + level;
    }
    return std::max(1, count);
}

}  // namespace

RandomCharacterGenerator::RandomCharacterGenerator(const std::filesystem::path& dataDir,
                                                   std::uint64_t seed)
    : dnd_(loadJson(dataDir / "dnd5e.json")),
      spells_(loadJson(dataDir / "spells.json")),
      seed_(seed),
      random_(seed) {}

int RandomCharacterGenerator::randomInt(int min, int max) {
    std::uniform_int_distribution<int> pick(min, max);
    return pick(random_);
}

std::string RandomCharacterGenerator::randomName() {
    static const std::vector<std::string> firstParts{
        "Ari", "Bel", "Cor", "Dara", "Eli", "Fira", "Galen", "Ira",
        "Lio", "Mira", "Neri", "Oren", "Rina", "Sera", "Tavi", "Vela",
    };
    static const std::vector<std::string> secondParts{
        "dan", "dor", "el", "en", "ia", "ian", "is", "or",
        "ra", "ren", "wen", "ya",
    };
    static const std::vector<std::string> familyNames{
        "del Vento", "della Quercia", "di Valchiara", "delle Brume",
        "Pietradura", "Rivaquieta", "Solealto", "Vallenera",
    };
    const auto choose = [&](const std::vector<std::string>& values) -> const std::string& {
        return values[static_cast<std::size_t>(randomInt(0, static_cast<int>(values.size()) - 1))];
    };
    return choose(firstParts) + choose(secondParts) + " " + choose(familyNames);
}

Sheet RandomCharacterGenerator::generate(int level,
                                         const std::optional<std::string>& requestedName) {
    if (level < 1 || level > 20) {
        throw std::invalid_argument("Random character level must be between 1 and 20");
    }

    const Json classDef = randomElement(dnd_["classes"], random_);
    const Json raceDef = randomElement(dnd_["races"], random_);
    const Json backgroundDef = randomElement(dnd_["backgrounds"], random_);
    const std::string classValue = stringField(classDef, "value");
    const std::string raceName = stringField(raceDef, "name");
    const std::string backgroundName = stringField(backgroundDef, "name");

    const auto manuals = dnd_.value("manuals", Json::array());
    std::vector<std::string> sources;
    for (const auto& manual : manuals) {
        const auto value = stringField(manual, "value");
        if (!value.empty()) sources.push_back(value);
    }

    std::string subclassName;
    const int subclassLevel = intField(classDef, "subclass_level", 99);
    if (level >= subclassLevel) {
        std::vector<Json> available;
        for (const auto& subclass : classDef.value("subclasses", Json::array())) {
            const auto subclassManuals = stringArray(subclass.value("manuals", Json::array()));
            const bool availableInSources = subclassManuals.empty()
                || std::any_of(subclassManuals.begin(), subclassManuals.end(),
                               [&](const std::string& source) {
                                   return std::find(sources.begin(), sources.end(), source) != sources.end();
                               });
            if (availableInSources) available.push_back(subclass);
        }
        if (available.empty()) {
            throw std::runtime_error("No available subclass for class " + classValue);
        }
        subclassName = stringField(randomElement(Json(available), random_), "name");
    }

    std::vector<int> rollPool;
    for (int rollIndex = 0; rollIndex < 6; ++rollIndex) {
        std::array<int, 4> dice{
            randomInt(1, 6), randomInt(1, 6), randomInt(1, 6), randomInt(1, 6),
        };
        std::sort(dice.begin(), dice.end());
        rollPool.push_back(dice[1] + dice[2] + dice[3]);
    }
    std::vector<int> assignment{0, 1, 2, 3, 4, 5};
    std::shuffle(assignment.begin(), assignment.end(), random_);

    Json stats = Json::object();
    Json rollAssignments = Json::object();
    for (std::size_t index = 0; index < kAbilities.size(); ++index) {
        const int rollIndex = assignment[index];
        stats[kAbilities[index]] = rollPool[static_cast<std::size_t>(rollIndex)];
        rollAssignments[kAbilities[index]] = rollIndex;
    }

    Json variantBonuses = Json::array();
    std::string variantFeat;
    std::string variantFeatStat;
    if (raceDef.value("variant_human", false)) {
        std::vector<std::string> abilities(kAbilities.begin(), kAbilities.end());
        std::shuffle(abilities.begin(), abilities.end(), random_);
        variantBonuses = {abilities[0], abilities[1]};

        std::vector<Json> availableFeats;
        for (const auto& feat : dnd_.value("feats", Json::array())) {
            const std::string description = stringField(feat, "description");
            if (description.find("Prerequisito:") == std::string::npos
                && description.find("Prerequisito ") == std::string::npos) {
                availableFeats.push_back(feat);
            }
        }
        if (availableFeats.empty()) {
            throw std::runtime_error("No unrestricted feat is available for a variant human");
        }
        const Json feat = randomElement(Json(availableFeats), random_);
        variantFeat = stringField(feat, "name");
        const int featBonus = intField(feat, "stat_bonus_value");
        if (featBonus > 0) {
            auto options = stringArray(feat.value("stat_options", Json::array()));
            if (options.empty()) {
                options.assign(kAbilities.begin(), kAbilities.end());
            }
            variantFeatStat = options[static_cast<std::size_t>(
                randomInt(0, static_cast<int>(options.size()) - 1))];
        }
    } else if (raceDef.value("half_elf_special", false)) {
        std::vector<std::string> abilities;
        for (const auto* ability : kAbilities) {
            if (std::string(ability) != "cha") abilities.emplace_back(ability);
        }
        std::shuffle(abilities.begin(), abilities.end(), random_);
        variantBonuses = {abilities[0], abilities[1]};
    }

    std::map<std::string, int> abilityScores;
    for (const auto* ability : kAbilities) {
        abilityScores[ability] = stats.value(ability, 10);
    }
    if (raceDef.contains("stat_bonuses") && raceDef["stat_bonuses"].is_object()) {
        for (auto it = raceDef["stat_bonuses"].begin(); it != raceDef["stat_bonuses"].end(); ++it) {
            if (it.value().is_number_integer()) abilityScores[it.key()] += it.value().get<int>();
        }
    }
    if (raceDef.value("variant_human", false)) {
        for (const auto& ability : variantBonuses) {
            abilityScores[ability.get<std::string>()] += 1;
        }
    } else if (raceDef.value("half_elf_special", false)) {
        abilityScores["cha"] += 2;
        for (const auto& ability : variantBonuses) {
            abilityScores[ability.get<std::string>()] += 1;
        }
    }
    if (!variantFeat.empty() && !variantFeatStat.empty()) {
        for (const auto& feat : dnd_.value("feats", Json::array())) {
            if (stringField(feat, "name") == variantFeat) {
                abilityScores[variantFeatStat] += intField(feat, "stat_bonus_value");
                break;
            }
        }
    }

    Json asiChoices = Json::array();
    for (const auto& asiLevel : classDef.value("asi_levels", Json::array())) {
        if (!asiLevel.is_number_integer() || asiLevel.get<int>() > level) continue;

        std::vector<std::string> plusTwoOptions;
        std::vector<std::string> plusOneOptions;
        for (const auto* ability : kAbilities) {
            const int score = abilityScores[ability];
            if (score <= 18) plusTwoOptions.emplace_back(ability);
            if (score <= 19) plusOneOptions.emplace_back(ability);
        }

        if (!plusTwoOptions.empty()) {
            const auto ability = plusTwoOptions[static_cast<std::size_t>(
                randomInt(0, static_cast<int>(plusTwoOptions.size()) - 1))];
            asiChoices.push_back({{"kind", "asi"}, {"plus", {{ability, 2}}}});
            abilityScores[ability] += 2;
        } else if (plusOneOptions.size() >= 2) {
            std::shuffle(plusOneOptions.begin(), plusOneOptions.end(), random_);
            const auto first = plusOneOptions[0];
            const auto second = plusOneOptions[1];
            asiChoices.push_back({{"kind", "asi"}, {"plus", {{first, 1}, {second, 1}}}});
            abilityScores[first] += 1;
            abilityScores[second] += 1;
        } else {
            std::vector<Json> unrestrictedFeats;
            for (const auto& feat : dnd_.value("feats", Json::array())) {
                const std::string description = stringField(feat, "description");
                if (description.find("Prerequisito:") == std::string::npos
                    && description.find("Prerequisito ") == std::string::npos
                    && intField(feat, "stat_bonus_value") == 0) {
                    unrestrictedFeats.push_back(feat);
                }
            }
            if (unrestrictedFeats.empty()) {
                throw std::runtime_error("No valid ASI or feat choice remains below the ability cap");
            }
            const Json feat = randomElement(Json(unrestrictedFeats), random_);
            asiChoices.push_back({{"kind", "feat"}, {"name", stringField(feat, "name")}});
        }
    }

    std::vector<std::string> allSkills;
    for (const auto& skill : dnd_.value("skills", Json::array())) {
        const auto key = stringField(skill, "key");
        if (!key.empty()) allSkills.push_back(key);
    }
    std::set<std::string> activeSkills;
    const auto addGrants = [&](const Json& source) {
        for (const auto& skill : stringArray(source.value("skill_grants", Json::array()))) {
            activeSkills.insert(skill);
        }
    };
    addGrants(raceDef);
    addGrants(backgroundDef);
    const auto classSkillChoices = randomChoices(
        classDef.value("skill_choices", Json::object()), allSkills, activeSkills, random_);
    const auto raceSkillChoices = randomChoices(
        raceDef.value("skill_choices", Json::object()), allSkills, activeSkills, random_);
    Json skills = Json::object();
    for (const auto& skill : activeSkills) skills[skill] = true;
    Json skillChoices = {
        {"class", classSkillChoices},
        {"race", raceSkillChoices},
    };

    Json classes = Json::array();
    classes.push_back({
        {"value", classValue},
        {"levels", level},
        {"subclass", subclassName},
        {"asi_choices", asiChoices},
    });

    Sheet sheet;
    sheet.kind = "character";
    sheet.subtype = "human";
    sheet.name = requestedName && !requestedName->empty() ? *requestedName : randomName();
    sheet.data = {
        {"classes", classes},
        {"level", level},
        {"background", backgroundName},
        {"race", raceName},
        {"sources", sources},
        {"stats", stats},
        {"stats_method", "roll"},
        {"racial_bonus_mode", "standard"},
        {"stats_roll_pool", rollPool},
        {"stats_roll_assign", rollAssignments},
        {"skills", skills},
        {"skill_choices", skillChoices},
        {"variant_bonuses", variantBonuses},
        {"generation", {
            {"method", "random"},
            {"generator_version", 1},
            {"seed", seed_},
        }},
    };
    if (!variantFeat.empty()) sheet.data["variant_feat"] = variantFeat;
    if (!variantFeatStat.empty()) sheet.data["variant_feat_stat"] = variantFeatStat;

    const auto statScore = [&](const std::string& ability) {
        int score = stats.value(ability, 10);
        if (raceDef.contains("stat_bonuses") && raceDef["stat_bonuses"].is_object()) {
            const auto& bonuses = raceDef["stat_bonuses"];
            if (bonuses.contains(ability) && bonuses[ability].is_number_integer()) {
                score += bonuses[ability].get<int>();
            }
        }
        if (raceDef.value("variant_human", false)
            && std::find(variantBonuses.begin(), variantBonuses.end(), Json(ability))
                != variantBonuses.end()) {
            score += 1;
        }
        if (raceDef.value("half_elf_special", false)) {
            if (ability == "cha") score += 2;
            if (std::find(variantBonuses.begin(), variantBonuses.end(), Json(ability))
                != variantBonuses.end()) {
                score += 1;
            }
        }
        for (const auto& choice : asiChoices) {
            const auto& plus = choice["plus"];
            if (plus.contains(ability)) score += plus[ability].get<int>();
        }
        if (!variantFeat.empty()) {
            for (const auto& feat : dnd_.value("feats", Json::array())) {
                if (stringField(feat, "name") == variantFeat
                    && variantFeatStat == ability) {
                    score += intField(feat, "stat_bonus_value");
                    break;
                }
            }
        }
        return score;
    };

    std::string spellListClass;
    const Json activeSpellcasting = spellcastingFor(classDef, subclassName, level, spellListClass);
    const std::string category = stringField(activeSpellcasting, "category", "martial");
    if (category != "martial") {
        const int maxLevel = maxSpellLevel(dnd_, activeSpellcasting, level);
        const int cantripCount = arrayInt(activeSpellcasting.value("cantrips_known", Json::array()), level - 1);
        const std::string prepMode = stringField(activeSpellcasting, "prep_mode");
        int spellCount = arrayInt(activeSpellcasting.value("spells_known", Json::array()), level - 1);
        if (prepMode == "prepared") {
            const std::string prepSource = stringField(activeSpellcasting, "prep_source");
            if (prepSource == "spellbook") {
                spellCount = 2 * level + 4;
            } else {
                spellCount = preparedCount(
                    activeSpellcasting, level,
                    statModifier(statScore(stringField(activeSpellcasting, "ability", "int"))));
            }
        }

        const std::string englishClass = classNameEnglish(spellListClass);
        std::vector<Json> cantripPool;
        std::vector<Json> leveledPool;
        std::set<std::string> included;
        for (const auto& spell : spells_) {
            const auto classesForSpell = stringArray(spell.value("classes", Json::array()));
            const bool classMatch = std::find(classesForSpell.begin(), classesForSpell.end(), englishClass)
                != classesForSpell.end();
            if (!classMatch) continue;
            const auto name = stringField(spell, "name");
            if (name.empty() || !included.insert(name).second) continue;
            const int spellLevel = intField(spell, "level", -1);
            if (spellLevel == 0) cantripPool.push_back(spell);
            else if (spellLevel > 0 && spellLevel <= maxLevel) leveledPool.push_back(spell);
        }

        if (sources.end() != std::find(sources.begin(), sources.end(), "tasha_italiano")) {
            const auto expanded = dnd_.value("tasha_expanded", Json::object()).value(
                spellListClass, Json::array());
            for (const auto& item : expanded) {
                const std::string name = item.is_object()
                    ? stringField(item, "name")
                    : (item.is_string() ? item.get<std::string>() : std::string{});
                if (name.empty() || included.find(name) != included.end()) continue;
                const auto spell = std::find_if(spells_.begin(), spells_.end(), [&](const Json& value) {
                    return stringField(value, "name") == name;
                });
                if (spell == spells_.end()) continue;
                const int spellLevel = intField(*spell, "level", -1);
                if (spellLevel == 0) cantripPool.push_back(*spell);
                else if (spellLevel > 0 && spellLevel <= maxLevel) leveledPool.push_back(*spell);
                included.insert(name);
            }
        }

        std::shuffle(cantripPool.begin(), cantripPool.end(), random_);
        std::shuffle(leveledPool.begin(), leveledPool.end(), random_);
        Json selectedCantrips = Json::array();
        Json selectedSpells = Json::array();
        const int cantripsToPick = std::min(cantripCount, static_cast<int>(cantripPool.size()));
        for (int index = 0; index < cantripsToPick; ++index) {
            selectedCantrips.push_back(stringField(cantripPool[static_cast<std::size_t>(index)], "name"));
        }
        const int spellsToPick = std::min(spellCount, static_cast<int>(leveledPool.size()));
        for (int index = 0; index < spellsToPick; ++index) {
            selectedSpells.push_back(stringField(leveledPool[static_cast<std::size_t>(index)], "name"));
        }
        if (!selectedCantrips.empty() || !selectedSpells.empty()) {
            sheet.data["spells"] = {
                {classValue, {{"cantrips", selectedCantrips}, {"spells", selectedSpells}}},
            };
        }
    }

    return sheet;
}

}  // namespace cz
