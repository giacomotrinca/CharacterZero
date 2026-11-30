#pragma once

#include "domain/SheetRepository.h"

#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace cz {

class SheetValidationError : public std::runtime_error {
public:
    using std::runtime_error::runtime_error;
};

class SheetService {
public:
    explicit SheetService(SheetRepository& repository) : repository_(repository) {}

    std::vector<Sheet> list();
    std::optional<Sheet> get(long long id);
    long long create(Sheet sheet);
    bool update(long long id, std::optional<std::string> name, std::optional<Json> data);
    bool remove(long long id);
    void validate(const Sheet& sheet) const;

private:
    SheetRepository& repository_;
};

}  // namespace cz
