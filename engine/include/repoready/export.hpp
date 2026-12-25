#pragma once

#include <string>

#include "repoready/scanner.hpp"

namespace repoready {

// Human-readable reports. Text taken from the repository is always escaped.
std::string toMarkdown(const ScanResult& result);
std::string toHtml(const ScanResult& result);  // standalone page without scripts

}  // namespace repoready
