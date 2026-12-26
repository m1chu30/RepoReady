#pragma once

#include <string>

#include "repoready/scanner.hpp"

namespace repoready {

// Serializes a scan result to the JSON contract (schemaVersion 1).
std::string toJson(const ScanResult& result);
std::string configJson(const std::filesystem::path& root);

}  // namespace repoready
