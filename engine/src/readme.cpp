#include "readme.hpp"

#include <fstream>
#include <initializer_list>
#include <string_view>
#include <system_error>

namespace repoready {
namespace {

// Larger files are not analyzed, so that a scan stays fast and bounded.
constexpr std::uintmax_t kMaxReadmeBytes = 256 * 1024;

bool containsAny(const std::string& text, std::initializer_list<std::string_view> words) {
    for (const std::string_view word : words) {
        if (text.find(word) != std::string::npos) {
            return true;
        }
    }
    return false;
}

void classifyHeading(std::string heading, ScanResult& result) {
    for (char& c : heading) {
        if (c >= 'A' && c <= 'Z') {
            c = static_cast<char>(c - 'A' + 'a');
        }
    }
    if (containsAny(heading, {"install", "setup", "set up", "build", "getting started", "quick start", "quickstart"})) {
        result.hasInstallSection = true;
    }
    if (containsAny(heading, {"usage", "using", "how to use", "example", "getting started", "quick start", "quickstart"})) {
        result.hasUsageSection = true;
    }
}

bool isUnderline(const std::string& line) {
    return line.size() >= 3 && (line[0] == '=' || line[0] == '-' || line[0] == '~')
        && line.find_first_not_of(line[0]) == std::string::npos;
}

}  // namespace

void analyzeReadme(const std::filesystem::path& file, const std::string& relative, ScanResult& result) {
    std::error_code error;
    const std::uintmax_t size = std::filesystem::file_size(file, error);
    std::ifstream input(file, std::ios::binary);
    if (error || !input) {
        ++result.unreadableEntries;
        return;
    }
    if (size > kMaxReadmeBytes) {
        return;
    }
    if (result.analyzedReadme.empty() || relative < result.analyzedReadme) {
        result.analyzedReadme = relative;
    }

    std::string line;
    std::string previous;
    std::string fence;  // non-empty while inside a fenced code block
    bool first = true;
    while (std::getline(input, line)) {
        if (first && line.starts_with("\xEF\xBB\xBF")) {
            line.erase(0, 3);
        }
        first = false;
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) {
            line.pop_back();
        }
        const std::size_t start = line.find_first_not_of(' ');
        const std::string text = start == std::string::npos ? std::string{} : line.substr(start);

        if (!fence.empty()) {
            if (text.starts_with(fence)) {
                fence.clear();
            }
        } else if (isUnderline(text) && !previous.empty()) {
            classifyHeading(previous, result);
            previous.clear();
            continue;
        } else if (text.starts_with("```") || text.starts_with("~~~")) {
            fence = text.substr(0, 3);
        } else if (!text.empty() && (text[0] == '#' || text[0] == '=')) {
            const std::size_t title = text.find_first_not_of(text[0]);
            if (title != std::string::npos && text[title] == ' ') {
                classifyHeading(text.substr(title), result);
            }
        }
        previous = fence.empty() ? text : std::string{};
    }
}

}  // namespace repoready
