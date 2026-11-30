#include "domain/GameSessionRepository.h"

#include <cstdint>

namespace cz {

namespace {

GameSession readSession(SQLite::Statement& query) {
    GameSession session;
    session.id = query.getColumn(0).getInt64();
    session.sheet_id = query.getColumn(1).getInt64();
    session.title = query.getColumn(2).getString();
    session.state = Json::parse(query.getColumn(3).getString(), nullptr, false);
    if (!session.state.is_object()) session.state = Json::object();
    session.started_at = query.getColumn(4).getString();
    if (!query.getColumn(5).isNull()) {
        session.ended_at = query.getColumn(5).getString();
    }
    session.updated_at = query.getColumn(6).getString();
    return session;
}

constexpr const char* kSessionColumns =
    "id, sheet_id, title, state, started_at, ended_at, updated_at";

}  // namespace

std::vector<GameSession> GameSessionRepository::listForSheet(long long sheetId) {
    std::vector<GameSession> sessions;
    SQLite::Statement query(
        db_.handle(),
        std::string("SELECT ") + kSessionColumns
            + " FROM game_sessions WHERE sheet_id = ? ORDER BY id DESC");
    query.bind(1, static_cast<int64_t>(sheetId));
    while (query.executeStep()) sessions.push_back(readSession(query));
    return sessions;
}

std::optional<GameSession> GameSessionRepository::get(long long id) {
    SQLite::Statement query(
        db_.handle(),
        std::string("SELECT ") + kSessionColumns + " FROM game_sessions WHERE id = ?");
    query.bind(1, static_cast<int64_t>(id));
    if (!query.executeStep()) return std::nullopt;
    return readSession(query);
}

std::optional<GameSession> GameSessionRepository::getActiveForSheet(long long sheetId) {
    SQLite::Statement query(
        db_.handle(),
        std::string("SELECT ") + kSessionColumns
            + " FROM game_sessions WHERE sheet_id = ? AND ended_at IS NULL "
              "ORDER BY id DESC LIMIT 1");
    query.bind(1, static_cast<int64_t>(sheetId));
    if (!query.executeStep()) return std::nullopt;
    return readSession(query);
}

std::optional<Json> GameSessionRepository::getLatestStateForSheet(long long sheetId) {
    SQLite::Statement query(
        db_.handle(),
        "SELECT state FROM game_sessions WHERE sheet_id = ? ORDER BY id DESC LIMIT 1");
    query.bind(1, static_cast<int64_t>(sheetId));
    if (!query.executeStep()) return std::nullopt;
    Json state = Json::parse(query.getColumn(0).getString(), nullptr, false);
    if (!state.is_object()) state = Json::object();
    return state;
}

long long GameSessionRepository::create(
    long long sheetId, const std::string& title, const Json& state) {
    SQLite::Statement query(
        db_.handle(),
        "INSERT INTO game_sessions(sheet_id, title, state) VALUES(?, ?, ?)");
    query.bind(1, static_cast<int64_t>(sheetId));
    query.bind(2, title);
    query.bind(3, state.dump());
    query.exec();
    return db_.handle().getLastInsertRowid();
}

bool GameSessionRepository::update(
    long long id, const std::optional<std::string>& title,
    const std::optional<Json>& state) {
    if (!title && !state) return false;

    std::string sql = "UPDATE game_sessions SET updated_at = datetime('now')";
    if (title) sql += ", title = ?";
    if (state) sql += ", state = ?";
    sql += " WHERE id = ? AND ended_at IS NULL";

    SQLite::Statement query(db_.handle(), sql);
    int parameter = 1;
    if (title) query.bind(parameter++, *title);
    if (state) query.bind(parameter++, state->dump());
    query.bind(parameter, static_cast<int64_t>(id));
    return query.exec() > 0;
}

bool GameSessionRepository::end(long long id) {
    SQLite::Statement query(
        db_.handle(),
        "UPDATE game_sessions SET ended_at = datetime('now'), "
        "updated_at = datetime('now') WHERE id = ? AND ended_at IS NULL");
    query.bind(1, static_cast<int64_t>(id));
    return query.exec() > 0;
}

}  // namespace cz
