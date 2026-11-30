#pragma once

#include "server/Json.h"

#include <optional>
#include <string>

namespace cz {

struct GameSession {
    long long id{0};
    long long sheet_id{0};
    std::string title;
    Json state{Json::object()};
    std::string started_at;
    std::optional<std::string> ended_at;
    std::string updated_at;

    Json toJson() const;
};

}  // namespace cz
