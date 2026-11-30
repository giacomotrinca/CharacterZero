#pragma once

#include "domain/Sheet.h"

#include <cstdint>
#include <filesystem>
#include <optional>
#include <random>
#include <string>

namespace cz {

class RandomCharacterGenerator {
public:
    RandomCharacterGenerator(const std::filesystem::path& dataDir, std::uint64_t seed);

    std::uint64_t seed() const noexcept { return seed_; }
    Sheet generate(int level, const std::optional<std::string>& name = std::nullopt);

private:
    int randomInt(int min, int max);
    std::string randomName();

    Json dnd_;
    Json spells_;
    std::uint64_t seed_;
    std::mt19937_64 random_;
};

}  // namespace cz
