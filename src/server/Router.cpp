#include "server/Router.h"
#include "server/Json.h"
#include "domain/Schema.h"
#include "domain/RandomCharacterGenerator.h"

#include <cstdint>
#include <filesystem>
#include <optional>
#include <random>
#include <string>
#include <utility>

namespace cz {

namespace {

void sendJson(httplib::Response& res, int status, const Json& body) {
    res.status = status;
    res.set_content(body.dump(), "application/json");
}

void sendError(httplib::Response& res, int status, const std::string& msg) {
    sendJson(res, status, {{"error", msg}});
}

std::optional<long long> parseId(const std::string& s) {
    if (s.empty()) return std::nullopt;
    try {
        size_t pos = 0;
        long long v = std::stoll(s, &pos);
        if (pos != s.size() || v < 0) return std::nullopt;
        return v;
    } catch (...) { return std::nullopt; }
}

}

Router::Router(httplib::Server& server, SheetService& service,
               GameSessionService& gameSessions, const std::string& webRoot)
    : server_(server), service_(service), gameSessions_(gameSessions), webRoot_(webRoot) {}

void Router::registerAll() {
    registerApi();
    registerStatic();
}

void Router::registerApi() {
    server_.Get("/api/health", [](const httplib::Request&, httplib::Response& res) {
        sendJson(res, 200, {{"status", "ok"}});
    });

    server_.Get("/api/schema", [](const httplib::Request&, httplib::Response& res) {
        sendJson(res, 200, Schema::toJson());
    });

    server_.Get("/api/sheets", [this](const httplib::Request&, httplib::Response& res) {
        Json arr = Json::array();
        for (const auto& s : service_.list()) arr.push_back(s.toJsonSummary());
        sendJson(res, 200, arr);
    });

    server_.Get(R"(/api/sheets/(\d+)/game-sessions)",
        [this](const httplib::Request& req, httplib::Response& res) {
            const auto sheetId = parseId(req.matches[1]);
            if (!sheetId) { sendError(res, 400, "Invalid sheet id"); return; }
            try {
                Json sessions = Json::array();
                for (const auto& session : gameSessions_.listForSheet(*sheetId)) {
                    sessions.push_back(session.toJson());
                }
                sendJson(res, 200, sessions);
            } catch (const GameSessionNotFoundError& error) {
                sendError(res, 404, error.what());
            }
        });

    server_.Post(R"(/api/sheets/(\d+)/game-sessions)",
        [this](const httplib::Request& req, httplib::Response& res) {
            const auto sheetId = parseId(req.matches[1]);
            if (!sheetId) { sendError(res, 400, "Invalid sheet id"); return; }
            Json body = Json::parse(req.body, nullptr, false);
            if (body.is_discarded() || !body.is_object()) {
                sendError(res, 400, "Invalid JSON body"); return;
            }
            for (auto it = body.begin(); it != body.end(); ++it) {
                if (it.key() != "title") {
                    sendError(res, 400, "Unsupported session field"); return;
                }
            }
            if (body.contains("title") && !body["title"].is_string()) {
                sendError(res, 400, "Title must be a string"); return;
            }
            const auto title = body.value("title", std::string("Sessione"));
            try {
                const auto session = gameSessions_.start(*sheetId, title);
                sendJson(res, 201, session.toJson());
            } catch (const GameSessionNotFoundError& error) {
                sendError(res, 404, error.what());
            } catch (const GameSessionConflictError& error) {
                sendError(res, 409, error.what());
            } catch (const GameSessionValidationError& error) {
                sendError(res, 400, error.what());
            } catch (const SQLite::Exception&) {
                sendError(res, 409, "A game session is already active for this sheet");
            }
        });

    server_.Put(R"(/api/sheets/(\d+)/game-sessions/(\d+))",
        [this](const httplib::Request& req, httplib::Response& res) {
            const auto sheetId = parseId(req.matches[1]);
            const auto sessionId = parseId(req.matches[2]);
            if (!sheetId || !sessionId) { sendError(res, 400, "Invalid id"); return; }
            Json body = Json::parse(req.body, nullptr, false);
            if (body.is_discarded() || !body.is_object()) {
                sendError(res, 400, "Invalid JSON body"); return;
            }

            std::optional<std::string> title;
            std::optional<Json> state;
            for (auto it = body.begin(); it != body.end(); ++it) {
                if (it.key() != "title" && it.key() != "state") {
                    sendError(res, 400, "Unsupported session field"); return;
                }
            }
            if (body.contains("title")) {
                if (!body["title"].is_string()) {
                    sendError(res, 400, "Title must be a string"); return;
                }
                title = body["title"].get<std::string>();
            }
            if (body.contains("state")) state = body["state"];

            try {
                if (!gameSessions_.update(*sheetId, *sessionId, std::move(title),
                                          std::move(state))) {
                    sendError(res, 404, "Game session not found"); return;
                }
                res.status = 204;
            } catch (const GameSessionNotFoundError& error) {
                sendError(res, 404, error.what());
            } catch (const GameSessionConflictError& error) {
                sendError(res, 409, error.what());
            } catch (const GameSessionValidationError& error) {
                sendError(res, 400, error.what());
            }
        });

    server_.Post(R"(/api/sheets/(\d+)/game-sessions/(\d+)/end)",
        [this](const httplib::Request& req, httplib::Response& res) {
            const auto sheetId = parseId(req.matches[1]);
            const auto sessionId = parseId(req.matches[2]);
            if (!sheetId || !sessionId) { sendError(res, 400, "Invalid id"); return; }
            try {
                if (!gameSessions_.end(*sheetId, *sessionId)) {
                    sendError(res, 404, "Game session not found"); return;
                }
                const auto session = gameSessions_.get(*sessionId);
                if (!session) { sendError(res, 404, "Game session not found"); return; }
                sendJson(res, 200, session->toJson());
            } catch (const GameSessionNotFoundError& error) {
                sendError(res, 404, error.what());
            } catch (const GameSessionConflictError& error) {
                sendError(res, 409, error.what());
            }
        });

    server_.Get(R"(/api/sheets/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
        auto id = parseId(req.matches[1]);
        if (!id) { sendError(res, 400, "Invalid id"); return; }
        auto s = service_.get(*id);
        if (!s) { sendError(res, 404, "Sheet not found"); return; }
        sendJson(res, 200, s->toJsonFull());
    });
    // Catch-all per ID non numerici
    server_.Get(R"(/api/sheets/(.+))", [](const httplib::Request&, httplib::Response& res) {
        sendError(res, 400, "Invalid id");
    });

    server_.Post("/api/sheets/random", [this](const httplib::Request& req, httplib::Response& res) {
        Json body = Json::parse(req.body, nullptr, false);
        if (body.is_discarded() || !body.is_object()) {
            sendError(res, 400, "Invalid JSON body"); return;
        }
        for (auto it = body.begin(); it != body.end(); ++it) {
            if (it.key() != "seed" && it.key() != "level" && it.key() != "name") {
                sendError(res, 400, "Unsupported random generation option"); return;
            }
        }

        int level = 1;
        if (body.contains("level")) {
            if (!body["level"].is_number_integer()) {
                sendError(res, 400, "Level must be an integer"); return;
            }
            level = body["level"].get<int>();
            if (level < 1 || level > 20) {
                sendError(res, 400, "Level must be between 1 and 20"); return;
            }
        }

        if (body.contains("name") && !body["name"].is_string()) {
            sendError(res, 400, "Name must be a string"); return;
        }

        std::uint64_t seed = 0;
        if (body.contains("seed")) {
            const auto& seedValue = body["seed"];
            if (seedValue.is_number_unsigned()) {
                seed = seedValue.get<std::uint64_t>();
            } else if (seedValue.is_number_integer()) {
                const auto signedSeed = seedValue.get<long long>();
                if (signedSeed < 0) {
                    sendError(res, 400, "Seed must be non-negative"); return;
                }
                seed = static_cast<std::uint64_t>(signedSeed);
            } else {
                sendError(res, 400, "Seed must be an integer"); return;
            }
        } else {
            std::random_device entropy;
            seed = (static_cast<std::uint64_t>(entropy()) << 32U) ^ entropy();
        }

        std::optional<std::string> name;
        if (body.contains("name")) name = body["name"].get<std::string>();
        try {
            RandomCharacterGenerator generator(
                std::filesystem::path(webRoot_) / "data", seed);
            auto sheet = generator.generate(level, name);
            const long long id = service_.create(std::move(sheet));
            sendJson(res, 201, {{"id", id}, {"seed", seed}, {"level", level}});
        } catch (const SheetValidationError& e) {
            sendError(res, 400, e.what());
        } catch (const std::exception&) {
            sendError(res, 500, "Unable to generate character");
        }
    });

    server_.Post("/api/sheets", [this](const httplib::Request& req, httplib::Response& res) {
        Json body = Json::parse(req.body, nullptr, false);
        if (body.is_discarded() || !body.is_object()) {
            sendError(res, 400, "Invalid JSON body"); return;
        }
        if (body.contains("kind") && !body["kind"].is_string()) {
            sendError(res, 400, "Invalid kind"); return;
        }
        if (body.contains("subtype") && !body["subtype"].is_string()) {
            sendError(res, 400, "Invalid subtype"); return;
        }
        if (body.contains("name") && !body["name"].is_string()) {
            sendError(res, 400, "Invalid name"); return;
        }
        Sheet s;
        s.kind    = body.value("kind",    std::string{});
        s.subtype = body.value("subtype", std::string{});
        s.name    = body.value("name",    std::string{});
        if (body.contains("data")) s.data = body["data"];

        try {
            const long long id = service_.create(std::move(s));
            sendJson(res, 201, {{"id", id}});
        } catch (const SheetValidationError& e) {
            sendError(res, 400, e.what());
        }
    });

    server_.Put(R"(/api/sheets/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
        auto id = parseId(req.matches[1]);
        if (!id) { sendError(res, 400, "Invalid id"); return; }
        Json body = Json::parse(req.body, nullptr, false);
        if (body.is_discarded() || !body.is_object()) {
            sendError(res, 400, "Invalid JSON body"); return;
        }
        std::optional<std::string> name;
        std::optional<Json> data;
        if (body.contains("name")) {
            if (!body["name"].is_string()) {
                sendError(res, 400, "Invalid name"); return;
            }
            name = body["name"].get<std::string>();
        }
        if (body.contains("data")) data = body["data"];

        try {
            if (!service_.update(*id, std::move(name), std::move(data))) {
                sendError(res, 404, "Sheet not found"); return;
            }
            res.status = 204;
        } catch (const SheetValidationError& e) {
            sendError(res, 400, e.what());
        }
    });
    server_.Put(R"(/api/sheets/(.+))", [](const httplib::Request&, httplib::Response& res) {
        sendError(res, 400, "Invalid id");
    });

    server_.Delete(R"(/api/sheets/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
        auto id = parseId(req.matches[1]);
        if (!id) { sendError(res, 400, "Invalid id"); return; }
        if (!service_.remove(*id)) { sendError(res, 404, "Sheet not found"); return; }
        res.status = 204;
    });
    server_.Delete(R"(/api/sheets/(.+))", [](const httplib::Request&, httplib::Response& res) {
        sendError(res, 400, "Invalid id");
    });
}

void Router::registerStatic() {
    server_.set_mount_point("/", webRoot_);
    // Disabilita la cache del browser per i file statici (utile in sviluppo):
    // garantisce che modifiche a CSS/JS/HTML siano sempre prelevate fresche.
    server_.set_post_routing_handler([](const httplib::Request& req, httplib::Response& res) {
        if (req.path.rfind("/api/", 0) == 0) return; // API: non toccare
        res.set_header("Cache-Control", "no-cache, no-store, must-revalidate");
        res.set_header("Pragma", "no-cache");
        res.set_header("Expires", "0");
    });
}

}
