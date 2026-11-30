#pragma once

#include "db/Database.h"
#include "domain/GameSession.h"

#include <optional>
#include <string>
#include <vector>

namespace cz {

class GameSessionRepository {
public:
    explicit GameSessionRepository(Database& db) : db_(db) {}

    std::vector<GameSession> listForSheet(long long sheetId);
    std::optional<GameSession> get(long long id);
    std::optional<GameSession> getActiveForSheet(long long sheetId);
    std::optional<Json> getLatestStateForSheet(long long sheetId);
    long long create(long long sheetId, const std::string& title, const Json& state);
    bool update(long long id, const std::optional<std::string>& title,
                const std::optional<Json>& state);
    bool end(long long id);

private:
    Database& db_;
};

}  // namespace cz
