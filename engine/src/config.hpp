#pragma once

#include <filesystem>
#include <set>
#include <string>

namespace repoready {

// Reads the optional .repoready file in the repository root and returns the
// disabled rule IDs. Throws std::invalid_argument if the file is invalid.
std::set<std::string> loadDisabledRules(const std::filesystem::path& root);

}  // namespace repoready
