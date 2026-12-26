#pragma once

#include "repoready/scanner.hpp"

namespace repoready {
void checkNpmScripts(const std::filesystem::path& root, const std::filesystem::path& manifest, ScanResult& result);
}  // namespace repoready
