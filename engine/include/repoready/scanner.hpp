#pragma once

#include <cstddef>
#include <filesystem>
#include <functional>
#include <map>
#include <set>
#include <string>

namespace repoready {

struct ScanOptions {
    std::size_t maxEntries = 100000;
    bool useConfig = true;  // read .repoready from the repository root
    std::function<void(std::size_t)> onProgress{};
};

struct ScanResult {
    std::size_t fileCount = 0;
    std::size_t directoryCount = 0;
    std::size_t skippedLinks = 0;
    std::size_t unreadableEntries = 0;
    bool truncated = false;
    bool hasReadme = false;
    bool hasLicense = false;
    bool hasContributing = false;
    bool hasSecurityPolicy = false;
    bool hasCodeOfConduct = false;
    bool hasCi = false;
    bool hasCiTests = false;
    bool hasCiBuild = false;
    bool hasGitignore = false;
    bool hasEmptyReadme = false;
    bool hasInstallSection = false;
    bool hasUsageSection = false;
    std::string analyzedReadme;  // relative path, empty if no README was analyzed
    std::string missingScripts;  // one DOC010 description per README, including line numbers
    std::map<std::string, std::size_t> languages;
    std::set<std::string> buildSystems;
    std::set<std::string> disabledRules;
    std::set<std::string> envFiles;  // relative UTF-8 paths, Git status unknown
    std::set<std::string> trackedEnvFiles;
    std::set<std::string> untrackedEnvFiles;
    std::set<std::string> brokenLinks;  // missing README link targets, relative UTF-8 paths
};

// Read-only scan. Throws std::invalid_argument if root is not a readable directory.
ScanResult scanRepository(const std::filesystem::path& root, const ScanOptions& options = {});

}  // namespace repoready
