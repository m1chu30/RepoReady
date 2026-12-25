#include "repoready/report.hpp"

#include <sstream>
#include <string_view>

#include "repoready/rules.hpp"
#include "repoready/version.hpp"

namespace repoready {
namespace {

std::string quote(std::string_view text) {
    constexpr char hex[] = "0123456789abcdef";
    std::string out = "\"";
    for (const char c : text) {
        const auto byte = static_cast<unsigned char>(c);
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (byte < 0x20) {
            out += "\\u00";
            out += hex[byte >> 4];
            out += hex[byte & 0x0f];
        } else {
            out += c;
        }
    }
    out += '"';
    return out;
}

const char* boolean(bool value) {
    return value ? "true" : "false";
}

}  // namespace

std::string toJson(const ScanResult& result) {
    std::ostringstream out;
    out << "{\"schemaVersion\":1"
        << ",\"engineVersion\":" << quote(version())
        << ",\"files\":" << result.fileCount
        << ",\"directories\":" << result.directoryCount
        << ",\"skippedLinks\":" << result.skippedLinks
        << ",\"unreadableEntries\":" << result.unreadableEntries
        << ",\"truncated\":" << boolean(result.truncated)
        << ",\"hasReadme\":" << boolean(result.hasReadme)
        << ",\"hasLicense\":" << boolean(result.hasLicense)
        << ",\"score\":" << score(evaluate(result))
        << ",\"languages\":{";

    const char* separator = "";
    for (const auto& [language, count] : result.languages) {
        out << separator << quote(language) << ':' << count;
        separator = ",";
    }

    out << "},\"buildSystems\":[";
    separator = "";
    for (const auto& system : result.buildSystems) {
        out << separator << quote(system);
        separator = ",";
    }
    out << "],\"findings\":[";
    separator = "";
    for (const Rule& rule : evaluate(result)) {
        out << separator << "{\"ruleId\":" << quote(rule.id)
            << ",\"severity\":" << quote(rule.severity)
            << ",\"description\":" << quote(rule.description)
            << ",\"path\":" << quote(rule.path)
            << ",\"resolution\":" << quote(rule.resolution)
            << ",\"explanation\":" << quote(rule.explanation) << '}';
        separator = ",";
    }
    out << "],\"disabledRules\":[";
    separator = "";
    for (const std::string& id : result.disabledRules) {
        out << separator << quote(id);
        separator = ",";
    }
    out << "]}";
    return out.str();
}

}  // namespace repoready
