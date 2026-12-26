#pragma once

#include <filesystem>
#include <string>
#include <string_view>
#include <vector>

namespace repoready {
// Views reference the engine's immutable templates. Existing file contents
// are never included in the plan.
struct InitEntry {
    std::string_view path;
    std::string_view content;
    bool skipped;
};

std::vector<InitEntry> planInit(const std::filesystem::path& root);
void writeNewFile(const std::filesystem::path& path, std::string_view content);
std::vector<std::string> initRepository(const std::filesystem::path& root, bool dryRun);
}
