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
std::string unifiedDiff(const InitEntry& entry);
std::string initJson(const std::vector<InitEntry>& plan);
std::vector<std::string> applyPreview(const std::filesystem::path& root, std::string_view expected,
                                      const std::vector<std::string_view>& selected);
void writeNewFile(const std::filesystem::path& path, std::string_view content);
std::vector<std::string> initRepository(const std::filesystem::path& root, bool dryRun);
}
