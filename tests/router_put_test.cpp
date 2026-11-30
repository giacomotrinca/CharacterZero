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

            cz::Sheet existing;
            existing.kind = "character";
            existing.subtype = "human";
            existing.name = "Test";
            const auto existingId = repo.create(existing);

            httplib::Server server;
            cz::Router router(server, repo, "");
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
                existingResponse, 204, "empty update for an existing sheet");
            passed &= expectCondition(
                repo.list().size() == 1, "invalid POST payloads must not create sheets");
            const auto sheetAfterInvalidPut = repo.get(existingId);
            passed &= expectCondition(
                sheetAfterInvalidPut && sheetAfterInvalidPut->name == "Test",
                "invalid PUT payload must not partially update the sheet");
        }
    } catch (const std::exception& e) {
        std::cerr << "FAIL: test setup or execution threw: " << e.what() << '\n';
        passed = false;
    }

    fs::remove_all(testDir);
    if (passed) std::cout << "PASS: API validation and PUT status behavior\n";
    return passed ? 0 : 1;
}
