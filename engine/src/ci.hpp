#pragma once

#include <filesystem>
#include <string>

#include "repoready/scanner.hpp"

namespace repoready {

// Records CI configuration and whether it appears to run tests.
void analyzeCiFile(const std::filesystem::path& file, const std::string& relative, ScanResult& result);

}  // namespace repoready
