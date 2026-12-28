#include "repoready/report.hpp"
#include "repoready/init.hpp"

#include <sstream>
#include <stdexcept>
#include <string_view>

#include "repoready/rules.hpp"
#include "repoready/version.hpp"
#include "config.hpp"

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

std::string initJson(const std::vector<InitEntry>& plan) {
    std::ostringstream out;
    out << '[';
    const char* separator = "";
    for (const auto& entry : plan) {
        out << separator << "{\"path\":" << quote(entry.path)
            << ",\"diff\":" << (entry.skipped ? "null" : quote(unifiedDiff(entry))) << '}';
        separator = ",";
    }
    out << ']';
    return out.str();
}

std::string configJson(const std::filesystem::path& root) {
    if (!std::filesystem::is_directory(std::filesystem::symlink_status(root))) {
        throw std::invalid_argument("Expected a repository directory.");
    }
    const auto disabled = loadDisabledRules(root);
    std::ostringstream out;
    out << "{\"rules\":[";
    const char* separator = "";
    for (const Rule& rule : allRules()) {
        out << separator << "{\"id\":" << quote(rule.id)
            << ",\"severity\":" << quote(rule.severity)
            << ",\"description\":" << quote(rule.description) << '}';
        separator = ",";
    }
    out << "],\"disabledRules\":[";
    separator = "";
    for (const auto& id : disabled) {
        out << separator << quote(id);
        separator = ",";
    }
    return out.str() + "]}";
}

std::string toJson(const ScanResult& result) {
    const auto findings = evaluate(result);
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
        << ",\"score\":" << score(findings)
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
    for (const Rule& rule : findings) {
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
