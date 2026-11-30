cmake_minimum_required(VERSION 3.20)
project(CharacterZero CXX)

option(CZ_ENABLE_E2E_TESTS "Enable opt-in Playwright browser tests" OFF)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

include(FetchContent)

FetchContent_Declare(
    httplib
    GIT_REPOSITORY https://github.com/yhirose/cpp-httplib.git
    GIT_TAG v0.18.1
    GIT_SHALLOW TRUE
)

FetchContent_Declare(
    json
    GIT_REPOSITORY https://github.com/nlohmann/json.git
    GIT_TAG v3.11.3
    GIT_SHALLOW TRUE
)

set(SQLITECPP_RUN_CPPLINT  OFF CACHE BOOL "" FORCE)
set(SQLITECPP_RUN_CPPCHECK OFF CACHE BOOL "" FORCE)
set(SQLITECPP_INTERNAL_SQLITE ON  CACHE BOOL "" FORCE)
FetchContent_Declare(
    SQLiteCpp
    GIT_REPOSITORY https://github.com/SRombauts/SQLiteCpp.git
    GIT_TAG 3.3.2
    GIT_SHALLOW TRUE
)

FetchContent_MakeAvailable(httplib json SQLiteCpp)

add_executable(CharacterZero
    src/main.cpp
    src/server/Router.cpp
    src/db/Database.cpp
    src/domain/Sheet.cpp
    src/domain/SheetRepository.cpp
    src/domain/Schema.cpp
)

target_include_directories(CharacterZero PRIVATE src)

target_link_libraries(CharacterZero PRIVATE
    httplib::httplib
    nlohmann_json::nlohmann_json
    SQLiteCpp
)

target_compile_definitions(CharacterZero PRIVATE
    CZ_WEB_ROOT="${CMAKE_SOURCE_DIR}/web"
    CZ_DATA_DIR="${CMAKE_SOURCE_DIR}/data"
    CZ_MIGRATIONS_DIR="${CMAKE_SOURCE_DIR}/src/db/migrations"
)

if(MSVC)
    target_compile_options(CharacterZero PRIVATE /W4)
else()
    target_compile_options(CharacterZero PRIVATE -Wall -Wextra -Wpedantic)
endif()

include(CTest)
if(CZ_ENABLE_E2E_TESTS AND NOT BUILD_TESTING)
    message(FATAL_ERROR "CZ_ENABLE_E2E_TESTS requires BUILD_TESTING=ON.")
endif()

if(BUILD_TESTING)
    add_executable(CharacterZeroRouterPutTest
        tests/router_put_test.cpp
        src/server/Router.cpp
        src/db/Database.cpp
        src/domain/Sheet.cpp
        src/domain/SheetRepository.cpp
        src/domain/Schema.cpp
    )

    target_include_directories(CharacterZeroRouterPutTest PRIVATE src)
    target_link_libraries(CharacterZeroRouterPutTest PRIVATE
        httplib::httplib
        nlohmann_json::nlohmann_json
        SQLiteCpp
    )
    target_compile_definitions(CharacterZeroRouterPutTest PRIVATE
        CZ_TEST_MIGRATIONS_DIR="${CMAKE_SOURCE_DIR}/src/db/migrations"
    )

    if(MSVC)
        target_compile_options(CharacterZeroRouterPutTest PRIVATE /W4)
    else()
        target_compile_options(CharacterZeroRouterPutTest PRIVATE -Wall -Wextra -Wpedantic)
    endif()

    add_test(NAME CharacterZeroRouterPutTest COMMAND CharacterZeroRouterPutTest)

    find_program(NODE_EXECUTABLE NAMES node)
    if(NODE_EXECUTABLE)
        execute_process(
            COMMAND "${NODE_EXECUTABLE}" --version
            OUTPUT_VARIABLE NODE_VERSION
            OUTPUT_STRIP_TRAILING_WHITESPACE
        )
        string(REGEX REPLACE "^v" "" NODE_VERSION "${NODE_VERSION}")
        if(NODE_VERSION VERSION_GREATER_EQUAL 18)
            add_test(
                NAME CharacterZeroSheetEditTest
                COMMAND "${NODE_EXECUTABLE}" --test
                        "${CMAKE_SOURCE_DIR}/tests/sheet_edit_test.js"
            )
        endif()
    endif()

    if(CZ_ENABLE_E2E_TESTS)
        if(NOT NODE_EXECUTABLE)
            message(FATAL_ERROR "CZ_ENABLE_E2E_TESTS requires Node.js 20 or newer.")
        endif()
        execute_process(
            COMMAND "${NODE_EXECUTABLE}" --version
            OUTPUT_VARIABLE E2E_NODE_VERSION
            OUTPUT_STRIP_TRAILING_WHITESPACE
        )
        string(REGEX REPLACE "^v" "" E2E_NODE_VERSION "${E2E_NODE_VERSION}")
        if(E2E_NODE_VERSION VERSION_LESS 20)
            message(FATAL_ERROR "CZ_ENABLE_E2E_TESTS requires Node.js 20 or newer.")
        endif()

        find_program(NPM_EXECUTABLE NAMES npm)
        if(NOT NPM_EXECUTABLE)
            message(FATAL_ERROR "CZ_ENABLE_E2E_TESTS requires npm.")
        endif()
        if(NOT EXISTS "${CMAKE_SOURCE_DIR}/tests/e2e/node_modules/@playwright/test")
            message(FATAL_ERROR
                "Install E2E dependencies with `npm ci` in tests/e2e before configuring.")
        endif()

        add_executable(CharacterZeroE2EServer
            tests/e2e/server.cpp
            src/server/Router.cpp
            src/db/Database.cpp
            src/domain/Sheet.cpp
            src/domain/SheetRepository.cpp
            src/domain/Schema.cpp
        )
        target_include_directories(CharacterZeroE2EServer PRIVATE src)
        target_link_libraries(CharacterZeroE2EServer PRIVATE
            httplib::httplib
            nlohmann_json::nlohmann_json
            SQLiteCpp
        )
        if(MSVC)
            target_compile_options(CharacterZeroE2EServer PRIVATE /W4)
        else()
            target_compile_options(CharacterZeroE2EServer PRIVATE -Wall -Wextra -Wpedantic)
        endif()

        add_test(
            NAME CharacterZeroBrowserE2E
            COMMAND "${CMAKE_COMMAND}" -E env
                    "CZ_BUILD_DIR=${CMAKE_BINARY_DIR}"
                    "CZ_E2E_SERVER_PATH=$<TARGET_FILE:CharacterZeroE2EServer>"
                    "CZ_E2E_PORT=18088"
                    "${NPM_EXECUTABLE}" --prefix "${CMAKE_SOURCE_DIR}/tests/e2e" test
        )
        set_tests_properties(CharacterZeroBrowserE2E PROPERTIES
            LABELS "E2E;browser"
            TIMEOUT 120
        )
    endif()
endif()
