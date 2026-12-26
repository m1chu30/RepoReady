#pragma once

#include <filesystem>
#include <string>
#include <string_view>

#include "repoready/scanner.hpp"

namespace repoready {

bool isInstallHeading(std::string_view lower);
bool isUsageHeading(std::string_view lower);

// Records which sections a README (Markdown, reStructuredText or AsciiDoc) has.
void analyzeReadme(const std::filesystem::path& file, const std::string& relative, ScanResult& result);

}  // namespace repoready
