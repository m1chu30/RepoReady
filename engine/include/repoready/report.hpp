#pragma once

#include <string>

#include "repoready/scanner.hpp"

namespace repoready {

// Serializes a scan result to the JSON contract (schemaVersion 1).
std::string toJson(const ScanResult& result);

}  // namespace repoready
