#include "domain/GameSession.h"

namespace cz {

Json GameSession::toJson() const {
    return {
        {"id", id},
        {"sheet_id", sheet_id},
        {"title", title},
        {"state", state},
        {"started_at", started_at},
        {"ended_at", ended_at ? Json(*ended_at) : Json(nullptr)},
        {"updated_at", updated_at},
    };
}

}  // namespace cz
