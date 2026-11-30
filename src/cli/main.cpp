#include "db/Database.h"
#include "domain/GameSessionRepository.h"
#include "domain/GameSessionService.h"
#include "domain/RandomCharacterGenerator.h"
#include "domain/SheetService.h"
#include "server/Json.h"

#include <filesystem>
#include <fstream>
#include <iostream>
#include <iterator>
#include <optional>
#include <random>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace fs = std::filesystem;

namespace {

using cz::Json;

void printUsage(std::ostream& out) {
    out << "CharacterZero CLI\n"
        << "Usage: cz [--db FILE] COMMAND [ARGS]\n\n"
        << "Commands:\n"
        << "  list                         List sheet summaries as JSON\n"
        << "  show ID                      Print one full sheet as JSON\n"
        << "  create FILE                  Create a sheet from a JSON file\n"
        << "  update ID FILE               Apply name/data fields from a JSON patch\n"
        << "  delete ID --yes              Delete a sheet\n"
        << "  validate [ID]                Validate one sheet or all sheets\n"
        << "  export ID [FILE]             Export one full sheet as JSON\n"
        << "  import FILE                  Create a sheet from an exported JSON file\n"
        << "  random [--seed N] [--level N] [--name NAME] [--preview]\n"
        << "                               Generate a playable random character\n"
        << "  session list SHEET_ID        List a character's play sessions\n"
        << "  session start SHEET_ID [TITLE]\n"
        << "                               Start a session (carries forward state)\n"
        << "  session show SESSION_ID      Print one session as JSON\n"
        << "  session update SESSION_ID FILE\n"
        << "                               Update session title/state from JSON\n"
        << "  session end SESSION_ID       End an active session\n"
        << "  help                         Show this help\n";
}

long long parseId(const std::string& value) {
    if (value.empty()) throw std::runtime_error("ID is required");
    try {
        std::size_t position = 0;
        const long long id = std::stoll(value, &position);
        if (position != value.size() || id < 0) {
            throw std::runtime_error("ID must be a non-negative integer");
        }
        return id;
    } catch (const std::invalid_argument&) {
        throw std::runtime_error("ID must be a non-negative integer");
    } catch (const std::out_of_range&) {
        throw std::runtime_error("ID is out of range");
    }
}

std::uint64_t parseSeed(const std::string& value) {
    if (value.empty() || value.front() == '-') {
        throw std::runtime_error("Seed must be a non-negative integer");
    }
    try {
        std::size_t position = 0;
        const auto seed = std::stoull(value, &position);
        if (position != value.size()) throw std::runtime_error("Invalid seed");
        return seed;
    } catch (const std::invalid_argument&) {
        throw std::runtime_error("Seed must be a non-negative integer");
    } catch (const std::out_of_range&) {
        throw std::runtime_error("Seed is out of range");
    }
}

Json readJsonObject(const fs::path& path) {
    std::ifstream input(path);
    if (!input) throw std::runtime_error("Cannot open JSON file: " + path.string());

    const std::string contents{std::istreambuf_iterator<char>(input),
                               std::istreambuf_iterator<char>()};
    Json value = Json::parse(contents, nullptr, false);
    if (value.is_discarded() || !value.is_object()) {
        throw std::runtime_error("Expected a JSON object in: " + path.string());
    }
    return value;
}

std::string requiredString(const Json& value, const char* field) {
    if (!value.contains(field) || !value[field].is_string()) {
        throw std::runtime_error(std::string("Field '") + field + "' must be a string");
    }
    return value[field].get<std::string>();
}

cz::Sheet sheetFromJson(const Json& value) {
    cz::Sheet sheet;
    sheet.kind = requiredString(value, "kind");
    sheet.subtype = requiredString(value, "subtype");
    sheet.name = requiredString(value, "name");
    if (value.contains("data")) sheet.data = value["data"];
    return sheet;
}

void writeJson(const Json& value, std::ostream& out) {
    out << value.dump(2) << '\n';
    if (!out) throw std::runtime_error("Failed to write JSON output");
}

void writeJsonFile(const Json& value, const fs::path& path) {
    std::ofstream output(path);
    if (!output) throw std::runtime_error("Cannot write JSON file: " + path.string());
    writeJson(value, output);
}

Json validationResult(cz::SheetService& service, const cz::Sheet& sheet) {
    try {
        service.validate(sheet);
        return {{"id", sheet.id}, {"valid", true}};
    } catch (const cz::SheetValidationError& error) {
        return {{"id", sheet.id}, {"valid", false}, {"error", error.what()}};
    }
}

int runCommand(cz::SheetService& service, cz::GameSessionService& gameSessions,
               int argc, char* argv[], int commandIndex) {
    if (commandIndex >= argc) {
        printUsage(std::cerr);
        return 2;
    }

    const std::string command = argv[commandIndex++];
    const int remaining = argc - commandIndex;

    if (command == "help" || command == "--help" || command == "-h") {
        printUsage(std::cout);
        return 0;
    }

    if (command == "list") {
        if (remaining != 0) throw std::runtime_error("list does not take arguments");
        Json sheets = Json::array();
        for (const auto& sheet : service.list()) sheets.push_back(sheet.toJsonSummary());
        writeJson(sheets, std::cout);
        return 0;
    }

    if (command == "show" || command == "export") {
        if (remaining < 1 || remaining > (command == "export" ? 2 : 1)) {
            throw std::runtime_error(command + " expects an ID and optional export file");
        }
        const long long id = parseId(argv[commandIndex]);
        const auto sheet = service.get(id);
        if (!sheet) throw std::runtime_error("Sheet not found: " + std::to_string(id));

        const Json output = sheet->toJsonFull();
        if (command == "export" && remaining == 2) {
            writeJsonFile(output, argv[commandIndex + 1]);
        } else {
            writeJson(output, std::cout);
        }
        return 0;
    }

    if (command == "create" || command == "import") {
        if (remaining != 1) throw std::runtime_error(command + " expects one JSON file");
        const auto sheet = sheetFromJson(readJsonObject(argv[commandIndex]));
        const long long id = service.create(sheet);
        writeJson({{"id", id}}, std::cout);
        return 0;
    }

    if (command == "random") {
        int level = 1;
        std::optional<std::uint64_t> requestedSeed;
        std::optional<std::string> name;
        bool preview = false;
        for (int index = commandIndex; index < argc; ++index) {
            const std::string option = argv[index];
            if (option == "--preview") {
                preview = true;
            } else if (option == "--level" || option == "--seed" || option == "--name") {
                if (index + 1 >= argc) throw std::runtime_error(option + " requires a value");
                const std::string value = argv[++index];
                if (option == "--level") {
                    std::size_t position = 0;
                    level = std::stoi(value, &position);
                    if (position != value.size()) throw std::runtime_error("Invalid level");
                } else if (option == "--seed") {
                    requestedSeed = parseSeed(value);
                } else {
                    name = value;
                }
            } else {
                throw std::runtime_error("Unknown random option: " + option);
            }
        }

        std::uint64_t seed = 0;
        if (requestedSeed) {
            seed = *requestedSeed;
        } else {
            std::random_device entropy;
            seed = (static_cast<std::uint64_t>(entropy()) << 32) ^ entropy();
        }

        cz::RandomCharacterGenerator generator(fs::path(CZ_WEB_ROOT) / "data", seed);
        const auto sheet = generator.generate(level, name);
        if (preview) {
            writeJson({{"seed", seed}, {"sheet", sheet.toJsonFull()}}, std::cout);
        } else {
            const long long id = service.create(sheet);
            writeJson({{"id", id}, {"seed", seed}, {"name", sheet.name}, {"level", level}},
                      std::cout);
        }
        return 0;
    }

    if (command == "session") {
        if (remaining < 1) {
            throw std::runtime_error("session expects a subcommand");
        }
        const std::string action = argv[commandIndex++];
        const int sessionArgs = argc - commandIndex;

        if (action == "list") {
            if (sessionArgs != 1) {
                throw std::runtime_error("session list expects a sheet ID");
            }
            Json sessions = Json::array();
            for (const auto& session :
                 gameSessions.listForSheet(parseId(argv[commandIndex]))) {
                sessions.push_back(session.toJson());
            }
            writeJson(sessions, std::cout);
            return 0;
        }

        if (action == "start") {
            if (sessionArgs < 1 || sessionArgs > 2) {
                throw std::runtime_error("session start expects a sheet ID and optional title");
            }
            const auto sheetId = parseId(argv[commandIndex]);
            const std::string title = sessionArgs == 2 ? argv[commandIndex + 1] : "Sessione";
            writeJson(gameSessions.start(sheetId, title).toJson(), std::cout);
            return 0;
        }

        if (action == "show") {
            if (sessionArgs != 1) {
                throw std::runtime_error("session show expects a session ID");
            }
            const auto session = gameSessions.get(parseId(argv[commandIndex]));
            if (!session) throw std::runtime_error("Game session not found");
            writeJson(session->toJson(), std::cout);
            return 0;
        }

        if (action == "update") {
            if (sessionArgs != 2) {
                throw std::runtime_error("session update expects a session ID and JSON file");
            }
            const auto sessionId = parseId(argv[commandIndex]);
            const auto existing = gameSessions.get(sessionId);
            if (!existing) throw std::runtime_error("Game session not found");
            const Json patch = readJsonObject(argv[commandIndex + 1]);
            for (auto it = patch.begin(); it != patch.end(); ++it) {
                if (it.key() != "title" && it.key() != "state") {
                    throw std::runtime_error("Unsupported session field: " + it.key());
                }
            }
            std::optional<std::string> title;
            std::optional<Json> state;
            if (patch.contains("title")) {
                if (!patch["title"].is_string()) {
                    throw std::runtime_error("Field 'title' must be a string");
                }
                title = patch["title"].get<std::string>();
            }
            if (patch.contains("state")) state = patch["state"];
            if (!gameSessions.update(existing->sheet_id, sessionId,
                                     std::move(title), std::move(state))) {
                throw std::runtime_error("Game session not found");
            }
            writeJson({{"updated", sessionId}}, std::cout);
            return 0;
        }

        if (action == "end") {
            if (sessionArgs != 1) {
                throw std::runtime_error("session end expects a session ID");
            }
            const auto sessionId = parseId(argv[commandIndex]);
            const auto existing = gameSessions.get(sessionId);
            if (!existing
                || !gameSessions.end(existing->sheet_id, sessionId)) {
                throw std::runtime_error("Active game session not found");
            }
            writeJson({{"ended", sessionId}}, std::cout);
            return 0;
        }

        throw std::runtime_error("Unknown session subcommand: " + action);
    }

    if (command == "update") {
        if (remaining != 2) throw std::runtime_error("update expects an ID and a JSON patch file");
        const long long id = parseId(argv[commandIndex]);
        const Json patch = readJsonObject(argv[commandIndex + 1]);

        for (auto it = patch.begin(); it != patch.end(); ++it) {
            if (it.key() != "name" && it.key() != "data") {
                throw std::runtime_error("Unsupported update field: " + it.key());
            }
        }

        std::optional<std::string> name;
        std::optional<Json> data;
        if (patch.contains("name")) {
            if (!patch["name"].is_string()) {
                throw std::runtime_error("Field 'name' must be a string");
            }
            name = patch["name"].get<std::string>();
        }
        if (patch.contains("data")) data = patch["data"];

        if (!service.update(id, std::move(name), std::move(data))) {
            throw std::runtime_error("Sheet not found: " + std::to_string(id));
        }
        writeJson({{"updated", id}}, std::cout);
        return 0;
    }

    if (command == "delete") {
        if (remaining != 2 || std::string(argv[commandIndex + 1]) != "--yes") {
            throw std::runtime_error("delete requires ID and --yes");
        }
        const long long id = parseId(argv[commandIndex]);
        if (!service.remove(id)) throw std::runtime_error("Sheet not found: " + std::to_string(id));
        writeJson({{"deleted", id}}, std::cout);
        return 0;
    }

    if (command == "validate") {
        if (remaining > 1) throw std::runtime_error("validate accepts at most one ID");

        Json results = Json::array();
        if (remaining == 1) {
            const long long id = parseId(argv[commandIndex]);
            const auto sheet = service.get(id);
            if (!sheet) throw std::runtime_error("Sheet not found: " + std::to_string(id));
            results.push_back(validationResult(service, *sheet));
        } else {
            for (const auto& sheet : service.list()) {
                results.push_back(validationResult(service, sheet));
            }
        }

        bool valid = true;
        for (const auto& result : results) valid = valid && result["valid"].get<bool>();
        writeJson({{"valid", valid}, {"checked", results.size()}, {"sheets", results}}, std::cout);
        return valid ? 0 : 1;
    }

    printUsage(std::cerr);
    throw std::runtime_error("Unknown command: " + command);
}

}  // namespace

int main(int argc, char* argv[]) {
    try {
        int commandIndex = 1;
        fs::path dbFile = fs::path(CZ_DATA_DIR) / "characterzero.db";
        if (commandIndex < argc && std::string(argv[commandIndex]) == "--db") {
            if (commandIndex + 1 >= argc) throw std::runtime_error("--db requires a file path");
            dbFile = argv[commandIndex + 1];
            commandIndex += 2;
        }

        if (commandIndex >= argc) {
            printUsage(std::cerr);
            return 2;
        }
        const std::string command = argv[commandIndex];
        if (command == "help" || command == "--help" || command == "-h") {
            printUsage(std::cout);
            return 0;
        }

        dbFile = fs::absolute(dbFile);
        cz::Database database(dbFile, CZ_MIGRATIONS_DIR);
        cz::SheetRepository repository(database);
        cz::SheetService service(repository);
        cz::GameSessionRepository gameSessionRepository(database);
        cz::GameSessionService gameSessionService(gameSessionRepository, repository);
        return runCommand(service, gameSessionService, argc, argv, commandIndex);
    } catch (const std::exception& error) {
        std::cerr << "Error: " << error.what() << '\n';
        return 1;
    }
}
