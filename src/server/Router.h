#pragma once
#include <httplib.h>
#include "domain/GameSessionService.h"
#include "domain/SheetService.h"
#include <string>

namespace cz {

class Router {
public:
    Router(httplib::Server& server, SheetService& service,
           GameSessionService& gameSessions, const std::string& webRoot);
    void registerAll();

private:
    void registerApi();
    void registerStatic();

    httplib::Server& server_;
    SheetService& service_;
    GameSessionService& gameSessions_;
    std::string      webRoot_;
};

}
