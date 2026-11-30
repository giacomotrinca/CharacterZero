#include "db/Database.h"
#include "domain/Sheet.h"
#include "domain/SheetRepository.h"
#include "server/Router.h"

#include <chrono>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <string>
#include <thread>

namespace fs = std::filesystem;

namespace {

bool expectStatus(const httplib::Result& response,
                  int expected,
                  const std::string& scenario) {
    if (!response) {
        std::cerr << "FAIL: " << scenario << " returned no HTTP response\n";
        return false;
    }
    if (response->status != expected) {
        std::cerr << "FAIL: " << scenario << " expected HTTP " << expected
                  << ", got " << response->status << '\n';
        return false;
    }
    return true;
}

bool expectCondition(bool condition, const std::string& scenario) {
    if (!condition) std::cerr << "FAIL: " << scenario << '\n';
    return condition;
}

}  // namespace

int main() {
    const auto suffix = std::chrono::steady_clock::now().time_since_epoch().count();
    const fs::path testDir =
        fs::temp_directory_path() / ("characterzero-router-put-" + std::to_string(suffix));
    fs::create_directories(testDir);

    bool passed = true;
    try {
        {
            cz::Database db(testDir / "test.db", CZ_TEST_MIGRATIONS_DIR);
            cz::SheetRepository repo(db);
            cz::SheetService service(repo);
            cz::GameSessionRepository gameSessionRepository(db);
            cz::GameSessionService gameSessionService(gameSessionRepository, repo);

            cz::Sheet existing;
            existing.kind = "character";
            existing.subtype = "human";
            existing.name = "Test";
            const auto existingId = repo.create(existing);

            httplib::Server server;
            cz::Router router(server, service, gameSessionService, CZ_TEST_WEB_ROOT);
            router.registerAll();

            const int port = server.bind_to_any_port("127.0.0.1");
            if (port <= 0) throw std::runtime_error("Could not bind test HTTP server");

            std::thread serverThread([&server] { server.listen_after_bind(); });
            httplib::Client client("127.0.0.1", port);
            client.set_connection_timeout(1, 0);

            httplib::Result missingResponse;
            httplib::Result existingResponse;
            httplib::Result invalidPostKindResponse;
            httplib::Result invalidPostSubtypeResponse;
            httplib::Result invalidPostNameResponse;
            httplib::Result invalidPostDataResponse;
            httplib::Result invalidPutNameResponse;
            httplib::Result invalidPutDataResponse;
            httplib::Result invalidRandomLevelResponse;
            httplib::Result randomCharacterResponse;
            httplib::Result initialGameSessionsResponse;
            httplib::Result missingSheetSessionsResponse;
            httplib::Result startGameSessionResponse;
            httplib::Result duplicateGameSessionResponse;
            httplib::Result invalidGameStateResponse;
            httplib::Result oversizedGameStateResponse;
            httplib::Result invalidGameConditionResponse;
            httplib::Result invalidGameRollResponse;
            httplib::Result validGameStateResponse;
            httplib::Result invalidCombatStateResponse;
            httplib::Result endGameSessionResponse;
            httplib::Result updateEndedGameSessionResponse;
            httplib::Result startFollowupGameSessionResponse;
            for (int attempt = 0; attempt < 100; ++attempt) {
                missingResponse =
                    client.Put("/api/sheets/999999", "{}", "application/json");
                if (missingResponse) break;
                std::this_thread::sleep_for(std::chrono::milliseconds(10));
            }
            if (missingResponse) {
                invalidPostKindResponse = client.Post(
                    "/api/sheets",
                    R"({"kind":[],"subtype":"human","name":"Invalid kind"})",
                    "application/json");
                invalidPostSubtypeResponse = client.Post(
                    "/api/sheets",
                    R"({"kind":"character","subtype":[],"name":"Invalid subtype"})",
                    "application/json");
                invalidPostNameResponse = client.Post(
                    "/api/sheets",
                    R"({"kind":"character","subtype":"human","name":42})",
                    "application/json");
                invalidPostDataResponse = client.Post(
                    "/api/sheets",
                    R"({"kind":"character","subtype":"human","name":"Invalid data","data":[]})",
                    "application/json");
                invalidPutNameResponse = client.Put(
                    "/api/sheets/" + std::to_string(existingId),
                    R"({"name":42})", "application/json");
                invalidPutDataResponse = client.Put(
                    "/api/sheets/" + std::to_string(existingId),
                    R"({"name":"Should not apply","data":[]})", "application/json");
                invalidRandomLevelResponse = client.Post(
                    "/api/sheets/random", R"({"level":21})", "application/json");
                randomCharacterResponse = client.Post(
                    "/api/sheets/random", R"({"seed":7,"level":5})", "application/json");
                const auto sessionsPath =
                    "/api/sheets/" + std::to_string(existingId) + "/game-sessions";
                initialGameSessionsResponse = client.Get(sessionsPath);
                missingSheetSessionsResponse =
                    client.Get("/api/sheets/999999/game-sessions");
                startGameSessionResponse = client.Post(
                    sessionsPath, R"({"title":"Sessione di prova"})", "application/json");
                if (startGameSessionResponse && startGameSessionResponse->status == 201) {
                    const auto createdSession = cz::Json::parse(
                        startGameSessionResponse->body, nullptr, false);
                    const auto sessionId = createdSession.is_object()
                        ? createdSession.value("id", 0LL)
                        : 0LL;
                    const auto sessionPath =
                        sessionsPath + "/" + std::to_string(sessionId);
                    duplicateGameSessionResponse = client.Post(
                        sessionsPath, R"({"title":"Sessione duplicata"})", "application/json");
                    invalidGameStateResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":13,"hp_max":12,"temp_hp":0,"exhaustion":0,"inspiration":false,"conditions":[],"notes":""}})",
                        "application/json");
                    oversizedGameStateResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":18446744073709551615,"hp_max":12,"temp_hp":0,"exhaustion":0,"inspiration":false,"conditions":[],"notes":""}})",
                        "application/json");
                    invalidGameConditionResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":1,"hp_max":12,"temp_hp":0,"exhaustion":0,"inspiration":false,"conditions":["unknown"],"notes":""}})",
                        "application/json");
                    invalidGameRollResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":1,"hp_max":12,"temp_hp":0,"exhaustion":0,"inspiration":false,"conditions":[],"notes":"","roll_log":[{"timestamp":"2026-12-01T10:00:00.000Z","label":"Atletica","kind":"skill","expression":"d20","rolls":[0],"kept":0,"modifier":4,"total":4,"mode":"normal"}]}})",
                        "application/json");
                    validGameStateResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":9,"hp_max":12,"temp_hp":3,"exhaustion":1,"inspiration":true,"conditions":["frightened"],"notes":"Ferita al braccio","roll_log":[{"timestamp":"2026-12-01T10:00:00.000Z","label":"Atletica","kind":"skill","expression":"d20","rolls":[12],"kept":12,"modifier":4,"total":16,"mode":"normal"}],"combat":{"round":1,"current_id":"hero","participants":[{"id":"hero","name":"Eroe","initiative":12,"initiative_modifier":2,"dex_modifier":2,"initiative_rolled":true,"is_owner":true,"hp_current":9,"hp_max":12,"conditions":[{"name":"frightened","remaining_turns":2}]},{"id":"goblin","name":"Goblin","initiative":10,"initiative_modifier":1,"dex_modifier":1,"initiative_rolled":true,"is_owner":false,"hp_current":7,"hp_max":7,"conditions":[]}]}}})",
                        "application/json");
                    invalidCombatStateResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":1,"hp_max":12,"temp_hp":0,"exhaustion":0,"inspiration":false,"conditions":[],"notes":"","combat":{"round":1,"current_id":"missing","participants":[{"id":"hero","name":"Eroe","initiative":12,"initiative_modifier":2,"dex_modifier":2,"initiative_rolled":true,"is_owner":true,"hp_current":1,"hp_max":12,"conditions":[]}]}}})",
                        "application/json");
                    endGameSessionResponse = client.Post(
                        sessionPath + "/end", "", "application/json");
                    updateEndedGameSessionResponse = client.Put(
                        sessionPath,
                        R"({"state":{"hp_current":9,"hp_max":12,"temp_hp":3,"exhaustion":1,"inspiration":true,"conditions":["frightened"],"notes":"Ferita al braccio","roll_log":[{"timestamp":"2026-12-01T10:00:00.000Z","label":"Atletica","kind":"skill","expression":"d20","rolls":[12],"kept":12,"modifier":4,"total":16,"mode":"normal"}],"combat":{"round":1,"current_id":"hero","participants":[{"id":"hero","name":"Eroe","initiative":12,"initiative_modifier":2,"initiative_rolled":true,"is_owner":true,"hp_current":9,"hp_max":12,"conditions":[{"name":"frightened","remaining_turns":2}]},{"id":"goblin","name":"Goblin","initiative":10,"initiative_modifier":1,"initiative_rolled":true,"is_owner":false,"hp_current":7,"hp_max":7,"conditions":[]}]}}})",
                        "application/json");
                    startFollowupGameSessionResponse = client.Post(
                        sessionsPath, R"({"title":"Sessione successiva"})", "application/json");
                }
                existingResponse = client.Put(
                    "/api/sheets/" + std::to_string(existingId), "{}", "application/json");
            }

            server.stop();
            serverThread.join();

            passed &= expectStatus(
                missingResponse, 404, "empty update for a missing sheet");
            passed &= expectStatus(
                invalidPostKindResponse, 400, "POST with non-string kind");
            passed &= expectStatus(
                invalidPostSubtypeResponse, 400, "POST with non-string subtype");
            passed &= expectStatus(
                invalidPostNameResponse, 400, "POST with non-string name");
            passed &= expectStatus(
                invalidPostDataResponse, 400, "POST with non-object data");
            passed &= expectStatus(
                invalidPutNameResponse, 400, "PUT with non-string name");
            passed &= expectStatus(
                invalidPutDataResponse, 400, "PUT with non-object data");
            passed &= expectStatus(
                invalidRandomLevelResponse, 400, "random character with level over 20");
            passed &= expectStatus(
                randomCharacterResponse, 201, "random character creation");
            passed &= expectStatus(
                initialGameSessionsResponse, 200, "list game sessions for a sheet");
            passed &= expectStatus(
                missingSheetSessionsResponse, 404, "list game sessions for a missing sheet");
            passed &= expectStatus(
                startGameSessionResponse, 201, "start a game session");
            passed &= expectStatus(
                duplicateGameSessionResponse, 409, "reject a second active game session");
            passed &= expectStatus(
                invalidGameStateResponse, 400, "reject invalid runtime hit points");
            passed &= expectStatus(
                oversizedGameStateResponse, 400, "reject overflowing runtime hit points");
            passed &= expectStatus(
                invalidGameConditionResponse, 400, "reject unknown runtime conditions");
            passed &= expectStatus(
                invalidGameRollResponse, 400, "reject malformed game roll log entries");
            passed &= expectStatus(
                validGameStateResponse, 204, "save runtime game state");
            passed &= expectStatus(
                invalidCombatStateResponse, 400, "reject a combat turn pointing to a missing actor");
            passed &= expectStatus(
                endGameSessionResponse, 200, "end a game session");
            passed &= expectStatus(
                updateEndedGameSessionResponse, 409, "reject updates to an ended session");
            passed &= expectStatus(
                startFollowupGameSessionResponse, 201, "start a follow-up session");
            passed &= expectStatus(
                existingResponse, 204, "empty update for an existing sheet");
            passed &= expectCondition(
                repo.list().size() == 2, "invalid POST payloads must not create sheets");
            const auto sheetAfterInvalidPut = repo.get(existingId);
            passed &= expectCondition(
                sheetAfterInvalidPut && sheetAfterInvalidPut->name == "Test",
                "invalid PUT payload must not partially update the sheet");
            auto randomBody = cz::Json::object();
            if (randomCharacterResponse) {
                randomBody = cz::Json::parse(randomCharacterResponse->body, nullptr, false);
            }
            const auto randomId = randomBody.is_object()
                ? randomBody.value("id", 0LL)
                : 0LL;
            const auto generated = repo.get(randomId);
            passed &= expectCondition(
                generated && generated->kind == "character"
                    && generated->data.value("level", 0) == 5,
                "random endpoint should persist the requested character level");
            const auto staticSheet = repo.get(existingId);
            passed &= expectCondition(
                staticSheet && staticSheet->data.empty(),
                "game state must not be written into the static sheet data");
            auto followupBody = cz::Json::object();
            if (startFollowupGameSessionResponse) {
                followupBody = cz::Json::parse(
                    startFollowupGameSessionResponse->body, nullptr, false);
            }
            const auto copiedState = followupBody.is_object()
                ? followupBody.value("state", cz::Json::object())
                : cz::Json::object();
            passed &= expectCondition(
                copiedState.value("hp_current", -1) == 9
                    && copiedState.value("conditions", cz::Json::array())
                        == cz::Json::array({"frightened"})
                    && copiedState.value("roll_log", cz::Json::array()).empty()
                    && copiedState.value("combat", cz::Json(nullptr)).is_null(),
                "a follow-up session should carry state, clear the roll log, and end combat");
            auto firstSessionBody = cz::Json::object();
            if (startGameSessionResponse) {
                firstSessionBody = cz::Json::parse(
                    startGameSessionResponse->body, nullptr, false);
            }
            const auto firstSessionId = firstSessionBody.is_object()
                ? firstSessionBody.value("id", 0LL)
                : 0LL;
            const auto followupSessionId = followupBody.is_object()
                ? followupBody.value("id", 0LL)
                : 0LL;
            repo.remove(existingId);
            passed &= expectCondition(
                !gameSessionRepository.get(firstSessionId)
                    && !gameSessionRepository.get(followupSessionId),
                "deleting a sheet should cascade-delete its play sessions");
        }
    } catch (const std::exception& e) {
        std::cerr << "FAIL: test setup or execution threw: " << e.what() << '\n';
        passed = false;
    }

    fs::remove_all(testDir);
    if (passed) std::cout << "PASS: API validation and PUT status behavior\n";
    return passed ? 0 : 1;
}
