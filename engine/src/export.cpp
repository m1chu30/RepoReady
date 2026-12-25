#include "repoready/export.hpp"

#include <string_view>

#include "repoready/rules.hpp"

namespace repoready {
namespace {

// A backslash before any ASCII punctuation is a literal character in Markdown.
std::string escapeMarkdown(std::string_view text) {
    std::string out;
    for (const char c : text) {
        const auto byte = static_cast<unsigned char>(c);
        if (byte < 32 || byte == 127) {
            out += ' ';
            continue;
        }
        const bool punctuation = (byte >= 33 && byte <= 47) || (byte >= 58 && byte <= 64)
            || (byte >= 91 && byte <= 96) || (byte >= 123 && byte <= 126);
        if (punctuation) {
            out += '\\';
        }
        out += c;
    }
    return out;
}

std::string escapeHtml(std::string_view text) {
    std::string out;
    for (const char c : text) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\'': out += "&#39;"; break;
            default: out += c;
        }
    }
    return out;
}

}  // namespace

std::string toMarkdown(const ScanResult& result) {
    const std::vector<Rule> findings = evaluate(result);
    std::string out = "# RepoReady report\n\nScore: **" + std::to_string(score(findings)) + "/100**\n\n"
        + "- Files: " + std::to_string(result.fileCount) + "\n"
        + "- Directories: " + std::to_string(result.directoryCount) + "\n";
    for (const auto& [language, count] : result.languages) {
        out += "- " + escapeMarkdown(language) + ": " + std::to_string(count) + "\n";
    }
    for (const std::string& system : result.buildSystems) {
        out += "- Build system: " + escapeMarkdown(system) + "\n";
    }
    if (result.truncated) {
        out += "\n**Warning:** entry limit reached, results are incomplete.\n";
    }
    for (const std::string& id : result.disabledRules) {
        out += "- Disabled rule: " + escapeMarkdown(id) + "\n";
    }
    out += "\n## Findings (" + std::to_string(findings.size()) + ")\n";
    for (const Rule& finding : findings) {
        out += "\n### " + std::string(finding.id) + " (" + std::string(finding.severity) + "): "
            + std::string(finding.description) + "\n\n"
            + "- Path: " + escapeMarkdown(finding.path) + "\n"
            + "- Fix: " + std::string(finding.resolution) + "\n"
            + "- Why: " + std::string(finding.explanation) + "\n";
    }
    return out;
}

std::string toHtml(const ScanResult& result) {
    const std::vector<Rule> findings = evaluate(result);
    std::string out = R"(<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RepoReady report</title>
<style>
:root { color-scheme: light dark; }
body { font-family: system-ui, sans-serif; max-width: 48rem; margin: 2rem auto; padding: 0 1rem; }
section { border: 1px solid #8886; border-left-width: 6px; border-radius: 6px; margin: 1rem 0; padding: 0 1rem; }
.error { border-left-color: #d33; }
.warning { border-left-color: #d90; }
.info { border-left-color: #38d; }
code { overflow-wrap: anywhere; }
</style>
</head>
<body>
<h1>RepoReady report</h1>
)";
    out += "<p>Score: <strong>" + std::to_string(score(findings)) + "/100</strong></p>\n<ul>\n"
        + "<li>Files: " + std::to_string(result.fileCount) + "</li>\n"
        + "<li>Directories: " + std::to_string(result.directoryCount) + "</li>\n";
    for (const auto& [language, count] : result.languages) {
        out += "<li>" + escapeHtml(language) + ": " + std::to_string(count) + "</li>\n";
    }
    for (const std::string& system : result.buildSystems) {
        out += "<li>Build system: " + escapeHtml(system) + "</li>\n";
    }
    for (const std::string& id : result.disabledRules) {
        out += "<li>Disabled rule: " + escapeHtml(id) + "</li>\n";
    }
    out += "</ul>\n";
    if (result.truncated) {
        out += "<p><strong>Warning:</strong> entry limit reached, results are incomplete.</p>\n";
    }
    out += "<h2>Findings (" + std::to_string(findings.size()) + ")</h2>\n";
    for (const Rule& finding : findings) {
        out += "<section class=\"" + escapeHtml(finding.severity) + "\">\n<h3>" + escapeHtml(finding.id) + " ("
            + escapeHtml(finding.severity) + "): " + escapeHtml(finding.description) + "</h3>\n"
            + "<p><code>" + escapeHtml(finding.path) + "</code></p>\n"
            + "<p><strong>Fix:</strong> " + escapeHtml(finding.resolution) + "</p>\n"
            + "<p>" + escapeHtml(finding.explanation) + "</p>\n</section>\n";
    }
    out += "</body>\n</html>\n";
    return out;
}

}  // namespace repoready
