#pragma once

#include "domain/GameSessionRepository.h"
#include "domain/SheetRepository.h"

#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace cz {

class GameSessionValidationError : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};

class GameSessionConflictError : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};

class GameSessionNotFoundError : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};

class GameSessionService {
public:
    GameSessionService(GameSessionRepository& repository, SheetRepository& sheets)
        : repository_(repository), sheets_(sheets) {}

    std::vector<GameSession> listForSheet(long long sheetId);
    std::optional<GameSession> get(long long sessionId);
    GameSession start(long long sheetId, std::string title);
    bool update(long long sheetId, long long sessionId,
                std::optional<std::string> title, std::optional<Json> state);
    bool end(long long sheetId, long long sessionId);
    void validateState(const Json& state) const;

    static Json emptyState();

private:
    void requireSheet(long long sheetId);

    GameSessionRepository& repository_;
    SheetRepository& sheets_;
};

}  // namespace cz
