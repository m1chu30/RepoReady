#pragma once

#include <filesystem>
#include <string>

#include "repoready/scanner.hpp"

namespace repoready {

// Records which sections a README (Markdown, reStructuredText or AsciiDoc) has.
void analyzeReadme(const std::filesystem::path& file, const std::string& relative, ScanResult& result);

}  // namespace repoready
