#include "readme.hpp"

#include <fstream>
#include <initializer_list>
#include <string_view>
#include <system_error>

namespace repoready {
namespace {

// Larger files are not analyzed, so that a scan stays fast and bounded.
constexpr std::uintmax_t kMaxReadmeBytes = 256 * 1024;
constexpr std::size_t kMaxBrokenLinks = 100;

namespace fs = std::filesystem;

int hexValue(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

std::string percentDecode(std::string_view text) {
    std::string out;
    for (std::size_t i = 0; i < text.size(); ++i) {
        if (text[i] == '%' && i + 2 < text.size() && hexValue(text[i + 1]) >= 0 && hexValue(text[i + 2]) >= 0) {
            out += static_cast<char>(hexValue(text[i + 1]) * 16 + hexValue(text[i + 2]));
            i += 2;
        } else {
            out += text[i];
        }
    }
    return out;
}

// Links and junctions are never followed, so a target behind one is assumed to exist.
bool isMissing(const fs::path& root, const fs::path& relative) {
    fs::path current = root;
    for (const fs::path& part : relative) {
        if (part.empty()) {
            continue;
        }
        current /= part;
        std::error_code error;
        const fs::file_type type = fs::symlink_status(current, error).type();
        if (type == fs::file_type::not_found) {
            return true;
        }
        if (error || (type != fs::file_type::directory && type != fs::file_type::regular)) {
            return false;
        }
    }
    return false;
}

void checkLink(std::string_view link, const fs::path& root, ScanResult& result) {
    link = link.substr(0, link.find_first_of("#?"));
    std::string target = percentDecode(link);
    // Skip URLs, drive letters, network paths and other targets that are not repository files.
    if (target.empty() || target.starts_with("//") || target.find_first_of(std::string_view(":\\\0", 3)) != std::string::npos) {
        return;
    }
    target.erase(0, target.find_first_not_of('/'));
    try {
        const fs::path relative = fs::path(std::u8string(target.begin(), target.end())).lexically_normal();
        if (relative.empty() || relative == "." || *relative.begin() == "..") {
            return;
        }
        if (result.brokenLinks.size() < kMaxBrokenLinks && isMissing(root, relative)) {
            const std::u8string utf8 = relative.generic_u8string();
            result.brokenLinks.insert(std::string(utf8.begin(), utf8.end()));
        }
    } catch (const std::exception&) {
        // Text that is not a valid path cannot be checked.
    }
}

// Extracts the destination that starts at position: <a b.md> or a.md "title".
std::string_view destination(std::string_view line, std::size_t position) {
    while (position < line.size() && line[position] == ' ') {
        ++position;
    }
    if (position < line.size() && line[position] == '<') {
        const std::size_t end = line.find('>', position);
        return end == std::string_view::npos ? std::string_view{} : line.substr(position + 1, end - position - 1);
    }
    std::size_t end = position;
    int depth = 0;
    while (end < line.size() && line[end] != ' ' && !(line[end] == ')' && depth == 0)) {
        depth += line[end] == '(' ? 1 : line[end] == ')' ? -1 : 0;
        ++end;
    }
    return line.substr(position, end - position);
}

void checkLinks(const std::string& text, const fs::path& root, ScanResult& result) {
    std::string line;  // the text without inline code spans
    bool code = false;
    for (const char c : text) {
        if (c == '`') {
            code = !code;
        } else if (!code) {
            line += c;
        }
    }
    for (std::size_t at = line.find("]("); at != std::string::npos; at = line.find("](", at + 2)) {
        checkLink(destination(line, at + 2), root, result);
    }
    if (line.starts_with("[") && !line.starts_with("[^")) {
        const std::size_t at = line.find("]:");
        if (at != std::string::npos) {
            checkLink(destination(line, at + 2), root, result);
        }
    }
}

bool containsAny(std::string_view text, std::initializer_list<std::string_view> words) {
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
    if (isInstallHeading(heading)) {
        result.hasInstallSection = true;
    }
    if (isUsageHeading(heading)) {
        result.hasUsageSection = true;
    }
}

bool isUnderline(const std::string& line) {
    return line.size() >= 3 && (line[0] == '=' || line[0] == '-' || line[0] == '~')
        && line.find_first_not_of(line[0]) == std::string::npos;
}

}  // namespace

bool isInstallHeading(std::string_view lower) {
    return containsAny(lower, {"install", "setup", "set up", "build", "getting started", "quick start", "quickstart"});
}

bool isUsageHeading(std::string_view lower) {
    return containsAny(lower, {"usage", "using", "how to use", "example", "getting started", "quick start", "quickstart"});
}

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

    const std::string extension = file.extension().string();
    const bool markdown = extension != ".rst" && extension != ".adoc";
    std::string line;
    std::string previous;
    std::string fence;  // non-empty while inside a fenced code block
    bool first = true;
    bool hasText = false;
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
        if (text.find_first_not_of(" \t") != std::string::npos) hasText = true;

        if (markdown && fence.empty() && !text.starts_with("```") && !text.starts_with("~~~")) {
            checkLinks(text, file.parent_path(), result);
        }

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
    if (result.analyzedReadme == relative) result.hasEmptyReadme = !hasText;
}

}  // namespace repoready
