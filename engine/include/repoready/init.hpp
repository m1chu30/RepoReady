#pragma once

#include <filesystem>
#include <string>
#include <vector>

namespace repoready {
std::vector<std::string> initRepository(const std::filesystem::path& root, bool dryRun);
}
