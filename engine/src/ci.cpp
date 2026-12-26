#include "ci.hpp"

#include <fstream>
#include <initializer_list>
#include <string_view>
#include <system_error>

namespace repoready {
namespace {

constexpr std::uintmax_t kMaxCiFileBytes = 256 * 1024;

bool containsAny(const std::string& text, std::initializer_list<std::string_view> words) {
    for (const std::string_view word : words) {
        if (text.find(word) != std::string::npos) {
            return true;
        }
    }
    return false;
}

bool isCiFile(const std::string& path) {
    if (path.starts_with(".github/workflows/")) {
        return path.find('/', 18) == std::string::npos && (path.ends_with(".yml") || path.ends_with(".yaml"));
    }
    return path == ".gitlab-ci.yml" || path == "azure-pipelines.yml" || path == ".circleci/config.yml"
        || path == "jenkinsfile";
}

bool runsTests(const std::string& line) {
    if (containsAny(line, {"ctest", "npm test", "npm run test", "yarn test", "pnpm test", "cargo test",
                           "go test", "pytest", "dotnet test", "make test", "node --test", "vitest",
                           "python -m unittest", "python3 -m unittest", "bun test", "swift test"})) {
        return true;
    }
    if (containsAny(line, {"mvn ", "mvnw "}) && containsAny(line, {"test", "verify", "package"})) {
        return true;
    }
    return containsAny(line, {"gradle ", "gradlew "}) && containsAny(line, {"test", "check", "build"});
}

std::string lower(std::string text) {
    for (char& c : text) {
        if (c >= 'A' && c <= 'Z') {
            c = static_cast<char>(c - 'A' + 'a');
        }
    }
    return text;
}

}  // namespace

void analyzeCiFile(const std::filesystem::path& file, const std::string& relative, ScanResult& result) {
    if (!isCiFile(lower(relative))) {
        return;
    }
    result.hasCi = true;

    std::error_code error;
    const std::uintmax_t size = std::filesystem::file_size(file, error);
    std::ifstream input(file, std::ios::binary);
    if (error || !input) {
        ++result.unreadableEntries;
        result.hasCiTests = true;  // unknown content: do not report missing tests
        result.hasCiBuild = true;
        return;
    }
    if (size > kMaxCiFileBytes) {
        result.hasCiTests = true;
        result.hasCiBuild = true;
        return;
    }

    const bool actions = lower(relative).starts_with(".github/workflows/");
    std::size_t block = std::string::npos;
    std::string line;
    while (std::getline(input, line)) {
        line = lower(line);
        const std::size_t start = line.find_first_not_of(" \t\r");
        if (start == std::string::npos || line[start] == '#' || line.compare(start, 2, "//") == 0) {
            continue;
        }
        line = line.substr(0, line.find(" #"));
        if (actions && (block == std::string::npos || start <= block)) {
            block = std::string::npos;
            const auto key = line.find_first_not_of("- \t", start);
            if (key == std::string::npos || line.compare(key, 4, "run:") != 0) continue;
            const auto value = line.find_first_not_of(" \t", key + 4);
            if (value == std::string::npos || line[value] == '|' || line[value] == '>') block = key;
            line.erase(0, key + 4);
        }
        if (runsTests(line)) {
            result.hasCiTests = true;
        }
        const auto cmd = line.find_first_not_of(" \t-");
        if (containsAny(line, {"cmake --build", "cmake --workflow", "ninja", "msbuild", "gmake"}) ||
            (cmd != std::string::npos && line.compare(cmd, 4, "make") == 0)) {
            result.hasCiBuild = true;
        }
    }
}

}  // namespace repoready
