#include "domain/SheetService.h"

#include "domain/Schema.h"

#include <algorithm>
#include <cctype>
#include <utility>

namespace cz {

namespace {

constexpr std::size_t kMaxNameLength = 200;

std::string trim(std::string value) {
    const auto notSpace = [](unsigned char ch) { return !std::isspace(ch); };
    value.erase(value.begin(), std::find_if(value.begin(), value.end(), notSpace));
    value.erase(std::find_if(value.rbegin(), value.rend(), notSpace).base(), value.end());
    return value;
}

void validateName(const std::string& name, const char* emptyMessage) {
    const auto normalized = trim(name);
    if (normalized.empty()) {
        throw SheetValidationError(emptyMessage);
    }
    if (normalized.size() > kMaxNameLength) {
        throw SheetValidationError("Name too long (max 200)");
    }
}

}  // namespace

std::vector<Sheet> SheetService::list() {
    return repository_.list();
}

std::optional<Sheet> SheetService::get(long long id) {
    return repository_.get(id);
}

long long SheetService::create(Sheet sheet) {
    sheet.name = trim(std::move(sheet.name));
    validate(sheet);
    return repository_.create(sheet);
}

bool SheetService::update(long long id,
                          std::optional<std::string> name,
                          std::optional<Json> data) {
    if (name) {
        *name = trim(std::move(*name));
        validateName(*name, "Name cannot be empty");
    }
    if (data && !data->is_object()) {
        throw SheetValidationError("Invalid data");
    }
    return repository_.update(id, name, data);
}

bool SheetService::remove(long long id) {
    return repository_.remove(id);
}

void SheetService::validate(const Sheet& sheet) const {
    if (!Schema::isValidKind(sheet.kind)) {
        throw SheetValidationError("Invalid kind");
    }
    if (!Schema::isValidSubtypeFor(sheet.kind, sheet.subtype)) {
        throw SheetValidationError("Invalid subtype for kind");
    }
    validateName(sheet.name, "Name required");
    if (!sheet.data.is_object()) {
        throw SheetValidationError("Invalid data");
    }
}

}  // namespace cz
