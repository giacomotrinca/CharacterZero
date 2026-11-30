#include "db/Database.h"
#include "domain/GameSessionRepository.h"
#include "domain/GameSessionService.h"
#include "domain/SheetRepository.h"
#include "domain/SheetService.h"
#include "server/Router.h"

#include <csignal>
#include <cstdio>
#include <exception>
#include <filesystem>
#include <httplib.h>
#include <stdexcept>
#include <string>

namespace fs = std::filesystem;

namespace {

httplib::Server* g_server = nullptr;

void handleSignal(int) {
    if (g_server) g_server->stop();
}

}  // namespace

int main(int argc, char* argv[]) {
    if (argc != 5) {
        std::fprintf(stderr,
                     "Usage: CharacterZeroE2EServer <db-file> <web-root> "
                     "<migrations-dir> <port>\n");
        return 2;
    }

    try {
        const fs::path dbFile = argv[1];
        const std::string webRoot = argv[2];
        const fs::path migrationsDir = argv[3];
        const int port = std::stoi(argv[4]);
        if (port <= 0 || port > 65535) {
            throw std::invalid_argument("port must be between 1 and 65535");
        }

        cz::Database db(dbFile, migrationsDir);
        cz::SheetRepository repo(db);
        cz::SheetService service(repo);
        cz::GameSessionRepository gameSessionRepository(db);
        cz::GameSessionService gameSessionService(gameSessionRepository, repo);
        httplib::Server server;
        server.set_payload_max_length(1 * 1024 * 1024);

        cz::Router router(server, service, gameSessionService, webRoot);
        router.registerAll();

        g_server = &server;
        std::signal(SIGINT, handleSignal);
        std::signal(SIGTERM, handleSignal);

        std::printf("E2E server listening on http://127.0.0.1:%d\n", port);
        std::fflush(stdout);
        if (!server.listen("127.0.0.1", port)) {
            std::fprintf(stderr, "Failed to bind 127.0.0.1:%d\n", port);
            return 1;
        }
        return 0;
    } catch (const std::exception& e) {
        std::fprintf(stderr, "E2E server failed: %s\n", e.what());
        return 1;
    }
}
