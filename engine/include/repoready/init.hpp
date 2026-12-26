#pragma once

#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

namespace repoready {
void writeNewFile(const std::filesystem::path& path, std::string_view content);
std::vector<std::string> initRepository(const std::filesystem::path& root, bool dryRun);
}
