#include "domain/GameSessionService.h"

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <regex>
#include <set>
#include <utility>

namespace cz {

namespace {

constexpr int kMaxHitPoints = 1'000'000;
constexpr std::size_t kMaxTitleLength = 120;
constexpr std::size_t kMaxNotesLength = 2'000;

const std::set<std::string> kConditions{
    "blinded", "charmed", "deafened", "frightened", "grappled",
    "incapacitated", "invisible", "paralyzed", "petrified", "poisoned",
    "prone", "restrained", "stunned", "unconscious",
};

std::string trim(std::string value) {
    const auto notSpace = [](unsigned char ch) { return !std::isspace(ch); };
    value.erase(value.begin(), std::find_if(value.begin(), value.end(), notSpace));
    value.erase(std::find_if(value.rbegin(), value.rend(), notSpace).base(), value.end());
    return value;
}

void validateTitle(const std::string& title) {
    if (title.empty()) throw GameSessionValidationError("Session title is required");
    if (title.size() > kMaxTitleLength) {
        throw GameSessionValidationError("Session title too long (max 120)");
    }
}

int requiredBoundedInteger(const Json& state, const char* key, int minimum, int maximum);

void validateRollLog(const Json& rollLog) {
    if (!rollLog.is_array() || rollLog.size() > 50) {
        throw GameSessionValidationError("State field 'roll_log' must be an array of at most 50 entries");
    }

    static const std::set<std::string> allowedFields{
        "timestamp", "label", "kind", "expression", "rolls",
        "kept", "modifier", "total", "mode",
    };
    static const std::set<std::string> allowedKinds{
        "check", "skill", "save", "initiative", "attack", "damage",
    };
    static const std::regex timestampPattern(
        R"(^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$)");
    static const std::regex expressionPattern(
        R"(^(?:d20|(?:[1-9]\d*)d(?:[1-9]\d*)|[1-9]\d*)$)");

    for (const auto& entry : rollLog) {
        if (!entry.is_object()) {
            throw GameSessionValidationError("Roll log entries must be objects");
        }
        for (auto it = entry.begin(); it != entry.end(); ++it) {
            if (allowedFields.find(it.key()) == allowedFields.end()) {
                throw GameSessionValidationError("Unsupported roll log field: " + it.key());
            }
        }

        for (const auto* key : {
                 "timestamp", "label", "kind", "expression", "rolls",
                 "kept", "modifier", "total", "mode",
             }) {
            if (!entry.contains(key)) {
                throw GameSessionValidationError(std::string("Roll log is missing '") + key + "'");
            }
        }

        const auto timestamp = entry["timestamp"];
        const auto label = entry["label"];
        const auto kind = entry["kind"];
        const auto expression = entry["expression"];
        const auto mode = entry["mode"];
        if (!timestamp.is_string()
            || !std::regex_match(timestamp.get_ref<const std::string&>(), timestampPattern)) {
            throw GameSessionValidationError("Roll log timestamp must be ISO-8601 UTC");
        }
        if (!label.is_string() || label.get_ref<const std::string&>().empty()
            || label.get_ref<const std::string&>().size() > 120) {
            throw GameSessionValidationError("Roll log label must contain 1–120 characters");
        }
        if (!kind.is_string() || allowedKinds.find(kind.get<std::string>()) == allowedKinds.end()) {
            throw GameSessionValidationError("Roll log kind is not supported");
        }
        if (!expression.is_string()
            || !std::regex_match(expression.get_ref<const std::string&>(), expressionPattern)) {
            throw GameSessionValidationError("Roll log expression is invalid");
        }
        if (!mode.is_string()
            || (mode != "normal" && mode != "advantage" && mode != "disadvantage")) {
            throw GameSessionValidationError("Roll log mode is invalid");
        }

        const auto rolls = entry["rolls"];
        if (!rolls.is_array() || rolls.size() > 100) {
            throw GameSessionValidationError("Roll log dice must be an array of at most 100 values");
        }
        int diceTotal = 0;
        for (const auto& roll : rolls) {
            if (!roll.is_number_integer()) {
                throw GameSessionValidationError("Roll log dice must be integers");
            }
            int value = 0;
            if (roll.is_number_unsigned()) {
                const auto unsignedValue = roll.get<std::uint64_t>();
                if (unsignedValue < 1 || unsignedValue > 100) {
                    throw GameSessionValidationError("Roll log die is out of range");
                }
                value = static_cast<int>(unsignedValue);
            } else {
                const auto signedValue = roll.get<std::int64_t>();
                if (signedValue < 1 || signedValue > 100) {
                    throw GameSessionValidationError("Roll log die is out of range");
                }
                value = static_cast<int>(signedValue);
            }
            diceTotal += value;
        }

        const int kept = requiredBoundedInteger(entry, "kept", 1, 10000);
        const int modifier = requiredBoundedInteger(entry, "modifier", -100, 100);
        const int total = requiredBoundedInteger(entry, "total", -100, 10000);
        const auto kindValue = kind.get<std::string>();
        const auto modeValue = mode.get<std::string>();
        if (modeValue == "normal") {
            if (kindValue == "damage") {
                if (kept != diceTotal && !rolls.empty()) {
                    throw GameSessionValidationError("Roll log damage subtotal does not match dice");
                }
                if (total != std::max(0, kept + modifier)) {
                    throw GameSessionValidationError("Roll log damage total is inconsistent");
                }
            } else if (rolls.size() != 1 || kept != rolls[0].get<int>()
                       || total != kept + modifier) {
                throw GameSessionValidationError("Roll log check total is inconsistent");
            }
        } else {
            if (kindValue == "damage" || rolls.size() != 2) {
                throw GameSessionValidationError("Advantage/disadvantage requires two d20 rolls");
            }
            const int selected = modeValue == "advantage"
                ? std::max(rolls[0].get<int>(), rolls[1].get<int>())
                : std::min(rolls[0].get<int>(), rolls[1].get<int>());
            if (kept != selected || total != kept + modifier) {
                throw GameSessionValidationError("Roll log check total is inconsistent");
            }
        }
    }
}

void validateCombat(const Json& combat) {
    if (combat.is_null()) return;
    if (!combat.is_object()) {
        throw GameSessionValidationError("State field 'combat' must be an object or null");
    }

    static const std::set<std::string> allowedFields{
        "round", "current_id", "participants",
    };
    static const std::set<std::string> participantFields{
        "id", "name", "initiative", "initiative_modifier", "dex_modifier", "initiative_rolled",
        "is_owner", "hp_current", "hp_max", "conditions",
    };
    static const std::regex participantIdPattern(R"(^[A-Za-z0-9_-]{1,40}$)");
    for (auto it = combat.begin(); it != combat.end(); ++it) {
        if (allowedFields.find(it.key()) == allowedFields.end()) {
            throw GameSessionValidationError("Unsupported combat field: " + it.key());
        }
    }

    requiredBoundedInteger(combat, "round", 1, 999);
    const auto currentId = combat.find("current_id");
    if (currentId == combat.end()
        || (!currentId->is_null() && !currentId->is_string())) {
        throw GameSessionValidationError("Combat current_id must be a string or null");
    }
    const auto participants = combat.find("participants");
    if (participants == combat.end() || !participants->is_array()
        || participants->size() > 50) {
        throw GameSessionValidationError("Combat participants must be an array of at most 50");
    }

    std::set<std::string> participantIds;
    bool hasOwner = false;
    bool currentParticipantFound = false;
    bool allInitiativeRolled = !participants->empty();
    for (const auto& participant : *participants) {
        if (!participant.is_object()) {
            throw GameSessionValidationError("Combat participants must be objects");
        }
        for (auto it = participant.begin(); it != participant.end(); ++it) {
            if (participantFields.find(it.key()) == participantFields.end()) {
                throw GameSessionValidationError("Unsupported combat participant field: " + it.key());
            }
        }
        for (const auto* key : {
                 "id", "name", "initiative", "initiative_modifier", "dex_modifier", "initiative_rolled",
                 "is_owner", "hp_current", "hp_max", "conditions",
             }) {
            if (!participant.contains(key)) {
                throw GameSessionValidationError(
                    std::string("Combat participant is missing '") + key + "'");
            }
        }

        const auto id = participant["id"];
        const auto name = participant["name"];
        if (!id.is_string()
            || !std::regex_match(id.get_ref<const std::string&>(), participantIdPattern)) {
            throw GameSessionValidationError("Combat participant id is invalid");
        }
        const auto idValue = id.get<std::string>();
        if (!participantIds.insert(idValue).second) {
            throw GameSessionValidationError("Combat participant ids must be unique");
        }
        if (!name.is_string() || name.get_ref<const std::string&>().empty()
            || name.get_ref<const std::string&>().size() > 120) {
            throw GameSessionValidationError("Combat participant name must contain 1–120 characters");
        }
        requiredBoundedInteger(participant, "initiative", -100, 150);
        requiredBoundedInteger(participant, "initiative_modifier", -100, 100);
        requiredBoundedInteger(participant, "dex_modifier", -20, 20);
        const auto initiativeRolled = participant.find("initiative_rolled");
        const auto isOwner = participant.find("is_owner");
        if (initiativeRolled == participant.end() || !initiativeRolled->is_boolean()
            || isOwner == participant.end() || !isOwner->is_boolean()) {
            throw GameSessionValidationError("Combat initiative and owner flags must be boolean");
        }
        if (!initiativeRolled->get<bool>()) allInitiativeRolled = false;
        if (isOwner->get<bool>()) {
            if (hasOwner) {
                throw GameSessionValidationError("Combat may include only one sheet character");
            }
            hasOwner = true;
        }

        const int hp = requiredBoundedInteger(participant, "hp_current", 0, kMaxHitPoints);
        const int maxHp = requiredBoundedInteger(participant, "hp_max", 0, kMaxHitPoints);
        if (hp > maxHp) {
            throw GameSessionValidationError("Combatant hit points cannot exceed maximum hit points");
        }
        if (!isOwner->get<bool>() && maxHp == 0) {
            throw GameSessionValidationError(
                "Non-player combatants need positive maximum hit points");
        }

        const auto conditions = participant.find("conditions");
        if (conditions == participant.end() || !conditions->is_array()
            || conditions->size() > kConditions.size()) {
            throw GameSessionValidationError("Combatant conditions must be an array");
        }
        std::set<std::string> seenConditions;
        for (const auto& condition : *conditions) {
            if (!condition.is_object() || condition.size() != 2
                || !condition.contains("name") || !condition.contains("remaining_turns")
                || !condition["name"].is_string()) {
                throw GameSessionValidationError("Combat condition has an invalid shape");
            }
            const auto conditionName = condition["name"].get<std::string>();
            if (kConditions.find(conditionName) == kConditions.end()
                || !seenConditions.insert(conditionName).second) {
                throw GameSessionValidationError("Combat condition is unknown or duplicated");
            }
            if (!condition["remaining_turns"].is_null()) {
                requiredBoundedInteger(condition, "remaining_turns", 1, 100);
            }
        }

        if (!currentId->is_null() && idValue == currentId->get<std::string>()) {
            currentParticipantFound = true;
        }
    }

    if (participants->empty() && !currentId->is_null()) {
        throw GameSessionValidationError("Empty combat cannot have a current participant");
    }
    if (!participants->empty() && !currentId->is_null() && !currentParticipantFound) {
        throw GameSessionValidationError("Combat current_id must reference a participant");
    }
    if (allInitiativeRolled && !participants->empty() && currentId->is_null()) {
        throw GameSessionValidationError("Combat needs a current participant after initiative");
    }
}

int requiredBoundedInteger(const Json& state, const char* key, int minimum, int maximum) {
    const auto it = state.find(key);
    if (it == state.end() || !it->is_number_integer()) {
        throw GameSessionValidationError(std::string("State field '") + key + "' must be an integer");
    }
    if (it->is_number_unsigned()) {
        const auto value = it->get<std::uint64_t>();
        if (value > static_cast<std::uint64_t>(maximum)) {
            throw GameSessionValidationError(
                std::string("State field '") + key + "' is out of range");
        }
        return static_cast<int>(value);
    }

    const auto value = it->get<std::int64_t>();
    if (value < minimum || value > maximum) {
        throw GameSessionValidationError(std::string("State field '") + key + "' is out of range");
    }
    return static_cast<int>(value);
}

}  // namespace

Json GameSessionService::emptyState() {
    return {
        {"hp_current", 0},
        {"hp_max", 0},
        {"temp_hp", 0},
        {"exhaustion", 0},
        {"inspiration", false},
        {"conditions", Json::array()},
        {"notes", ""},
        {"roll_log", Json::array()},
        {"combat", nullptr},
    };
}

void GameSessionService::requireSheet(long long sheetId) {
    if (sheetId < 0 || !sheets_.get(sheetId)) {
        throw GameSessionNotFoundError("Sheet not found");
    }
}

std::vector<GameSession> GameSessionService::listForSheet(long long sheetId) {
    requireSheet(sheetId);
    return repository_.listForSheet(sheetId);
}

std::optional<GameSession> GameSessionService::get(long long sessionId) {
    return repository_.get(sessionId);
}

GameSession GameSessionService::start(long long sheetId, std::string title) {
    requireSheet(sheetId);
    title = trim(std::move(title));
    validateTitle(title);
    if (repository_.getActiveForSheet(sheetId)) {
        throw GameSessionConflictError("A game session is already active for this sheet");
    }

    Json state = repository_.getLatestStateForSheet(sheetId).value_or(emptyState());
    state["roll_log"] = Json::array();
    state["combat"] = nullptr;
    validateState(state);
    const auto sessionId = repository_.create(sheetId, title, state);
    return repository_.get(sessionId).value();
}

bool GameSessionService::update(
    long long sheetId, long long sessionId,
    std::optional<std::string> title, std::optional<Json> state) {
    requireSheet(sheetId);
    const auto existing = repository_.get(sessionId);
    if (!existing || existing->sheet_id != sheetId) return false;
    if (existing->ended_at) {
        throw GameSessionConflictError("An ended game session cannot be changed");
    }
    if (title) {
        *title = trim(std::move(*title));
        validateTitle(*title);
    }
    if (state) validateState(*state);
    if (!title && !state) {
        throw GameSessionValidationError("At least one session field is required");
    }
    return repository_.update(sessionId, title, state);
}

bool GameSessionService::end(long long sheetId, long long sessionId) {
    requireSheet(sheetId);
    const auto existing = repository_.get(sessionId);
    if (!existing || existing->sheet_id != sheetId) return false;
    if (existing->ended_at) {
        throw GameSessionConflictError("Game session has already ended");
    }
    return repository_.end(sessionId);
}

void GameSessionService::validateState(const Json& state) const {
    if (!state.is_object()) throw GameSessionValidationError("State must be an object");

    static const std::set<std::string> allowedFields{
        "hp_current", "hp_max", "temp_hp", "exhaustion",
        "inspiration", "conditions", "notes", "roll_log", "combat",
    };
    for (auto it = state.begin(); it != state.end(); ++it) {
        if (allowedFields.find(it.key()) == allowedFields.end()) {
            throw GameSessionValidationError("Unsupported state field: " + it.key());
        }
    }

    const int currentHp = requiredBoundedInteger(state, "hp_current", 0, kMaxHitPoints);
    const int maximumHp = requiredBoundedInteger(state, "hp_max", 0, kMaxHitPoints);
    requiredBoundedInteger(state, "temp_hp", 0, kMaxHitPoints);
    requiredBoundedInteger(state, "exhaustion", 0, 6);
    if (currentHp > maximumHp) {
        throw GameSessionValidationError("Current hit points cannot exceed maximum hit points");
    }

    const auto inspiration = state.find("inspiration");
    if (inspiration == state.end() || !inspiration->is_boolean()) {
        throw GameSessionValidationError("State field 'inspiration' must be boolean");
    }

    const auto conditions = state.find("conditions");
    if (conditions == state.end() || !conditions->is_array()) {
        throw GameSessionValidationError("State field 'conditions' must be an array");
    }
    std::set<std::string> seenConditions;
    for (const auto& condition : *conditions) {
        if (!condition.is_string()) {
            throw GameSessionValidationError("Conditions must be strings");
        }
        const auto value = condition.get<std::string>();
        if (kConditions.find(value) == kConditions.end()) {
            throw GameSessionValidationError("Unsupported condition: " + value);
        }
        if (!seenConditions.insert(value).second) {
            throw GameSessionValidationError("Duplicate condition: " + value);
        }
    }

    const auto notes = state.find("notes");
    if (notes == state.end() || !notes->is_string()) {
        throw GameSessionValidationError("State field 'notes' must be a string");
    }
    if (notes->get_ref<const std::string&>().size() > kMaxNotesLength) {
        throw GameSessionValidationError("Session notes too long (max 2000)");
    }

    if (state.contains("roll_log")) validateRollLog(state["roll_log"]);
    if (state.contains("combat")) validateCombat(state["combat"]);
}

}  // namespace cz
