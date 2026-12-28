#include <chrono>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <string_view>
#include <vector>

#include "cli.hpp"

namespace {

int failures = 0;

std::string utf8(const std::filesystem::path& path) {
    const std::u8string text = path.u8string();
    return std::string(text.begin(), text.end());
}

void expectExit(const std::vector<std::string_view>& args, int expected, std::string_view name) {
    std::ostringstream out;
    std::ostringstream err;
    const int actual = repoready::cli::run(args, out, err);
    if (actual != expected) {
        std::cerr << name << ": expected exit " << expected << ", got " << actual << '\n';
        ++failures;
    }
}

}  // namespace

int main() {
    using repoready::cli::kExitSuccess;
    using repoready::cli::kExitUsageError;

    expectExit({}, kExitSuccess, "no arguments");
    expectExit({"help"}, kExitSuccess, "help");
    expectExit({"version"}, kExitSuccess, "version");
    expectExit({"unknown"}, kExitUsageError, "unknown command");
    expectExit({"version", "extra"}, kExitUsageError, "extra argument");
    expectExit({"scan"}, kExitUsageError, "scan without path");
    expectExit({"scan", "."}, kExitSuccess, "scan current directory");
    expectExit({"scan", "missing-directory"}, kExitUsageError, "scan missing path");
    expectExit({"scan", ".", "--format", "text"}, kExitSuccess, "text format");
    expectExit({"scan", ".", "--format", "xml"}, kExitUsageError, "unknown format");
    expectExit({"scan", ".", "--format"}, kExitUsageError, "missing format value");

    expectExit({"rules"}, kExitSuccess, "rules");
    expectExit({"dashboard", "extra"}, kExitUsageError, "unexpected dashboard argument");

    // An empty directory has warnings and notes, but no errors.
    const auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
    // macOS may expose its temporary directory through /var -> /private/var.
    // Keep the real test directory separate from the deliberate link below.
    const auto empty = std::filesystem::canonical(std::filesystem::temp_directory_path())
        / ("repoready_cli_" + std::to_string(stamp));
    std::filesystem::create_directories(empty);
    const std::string path = utf8(empty);
    using repoready::cli::kExitFindings;
    expectExit({"scan", path}, kExitSuccess, "findings without --fail-on");
    expectExit({"scan", path, "--fail-on", "error"}, kExitSuccess, "no errors");
    expectExit({"scan", path, "--fail-on", "warning"}, kExitFindings, "warnings");
    expectExit({"scan", path, "--fail-on", "info", "--format", "json"}, kExitFindings, "both options");
    expectExit({"scan", path, "--fail-on", "low"}, kExitUsageError, "unknown severity");
    expectExit({"scan", path, "--format", "json", "--format", "json"}, kExitUsageError, "repeated option");
    expectExit({"scan", path, "--format", "markdown"}, kExitSuccess, "markdown");
    const std::string report = utf8(empty / "report.html");
    expectExit({"scan", path, "--format", "html", "--output", report}, kExitSuccess, "output file");
    expectExit({"scan", path, "--output", report}, kExitUsageError, "no overwrite");
    if (!std::filesystem::exists(report) || std::filesystem::file_size(report) == 0) {
        std::cerr << "--output: report not written\n";
        ++failures;
    }
    std::ofstream(empty / ".repoready") << "disable = DOC001, DOC002\n";
    std::ostringstream settings, data, progress;
    if (repoready::cli::run({"config", path}, settings, progress) != kExitSuccess ||
        settings.str().find("\"disabledRules\":[\"DOC001\",\"DOC002\"]") == std::string::npos ||
        repoready::cli::run({"scan", path, "--format", "json", "--progress"}, data, progress) != kExitSuccess ||
        progress.str().find("(done)") == std::string::npos || data.str().find("Scanned ") != std::string::npos ||
        !data.str().starts_with("{\"schemaVersion\"")) {
        std::cerr << "Unexpected progress or configuration output\n";
        ++failures;
    }
    expectExit({"config"}, kExitUsageError, "missing config path");
    expectExit({"scan", path, "--fail-on", "warning"}, kExitSuccess, "disabled rules");
    expectExit({"scan", path, "--no-config", "--fail-on", "warning"}, kExitFindings, "--no-config");
    expectExit({"init"}, kExitUsageError, "missing init path");
    expectExit({"init", path, "--force"}, kExitUsageError, "bad init option");
    expectExit({"init", report}, kExitUsageError, "init on file");
    std::ostringstream machine, diagnostics;
    if (repoready::cli::run({"init", path, "--dry-run", "--json"}, machine, diagnostics) != kExitSuccess)
        ++failures;
    auto plan = machine.str();
    if (!plan.empty() && plan.back() == '\n') plan.pop_back();
    expectExit({"init", path, "--apply", plan, "../other"}, kExitUsageError, "unknown template");
    expectExit({"init", path, "--apply", plan + " ", "SECURITY.md"}, kExitUsageError, "modified preview");
    expectExit({"init", path, "--apply", plan, "SECURITY.md", "SECURITY.md"}, kExitUsageError, "duplicate");
    if (std::filesystem::exists(empty / "SECURITY.md")) ++failures;
    std::ofstream(empty / "SECURITY.md") << "keep";
    expectExit({"init", path, "--apply", plan, "CONTRIBUTING.md"}, kExitUsageError, "changed plan");
    if (std::filesystem::exists(empty / "CONTRIBUTING.md") ||
        std::filesystem::file_size(empty / "SECURITY.md") != 4) ++failures;
    std::filesystem::remove(empty / "SECURITY.md");
    std::ofstream(empty / ".github") << "blocked";
    expectExit({"init", path}, kExitUsageError, "invalid template parent");
    if (std::filesystem::exists(empty / "CONTRIBUTING.md")) ++failures;
    std::filesystem::remove(empty / ".github");
#ifndef _WIN32
    std::filesystem::create_directory(empty / "other");
    std::filesystem::create_directory_symlink(empty / "other", empty / ".github");
    expectExit({"init", path}, kExitUsageError, "linked template parent");
    if (!std::filesystem::is_empty(empty / "other")) ++failures;
    std::filesystem::remove(empty / ".github");
#endif
    std::ostringstream terminal, status;
    if (repoready::cli::run({"scan", path}, terminal, status, true) != kExitSuccess ||
        terminal.str().find("Overall score:") == std::string::npos ||
        terminal.str().find("Scan completed in") == std::string::npos ||
        status.str().find("Analyzing repository") == std::string::npos) {
        std::cerr << "Unexpected interactive scan output:\n" << terminal.str() << status.str();
        ++failures;
    }
    std::filesystem::create_directory(empty / "docs");
    std::ofstream(empty / "docs/SECURITY.md") << "keep";
    std::ofstream(empty / "CONTRIBUTING.md") << "mine";
    std::ostringstream preview, created, repeated, errors;
    if (repoready::cli::run({"init", path, "--dry-run"}, preview, errors) != kExitSuccess ||
        preview.str().find("Would create .github/ISSUE_TEMPLATE/bug_report.md") == std::string::npos ||
        preview.str().find("Skipped (already present) CONTRIBUTING.md") == std::string::npos ||
        preview.str().find("Skipped (already present) SECURITY.md") == std::string::npos ||
        preview.str().find("+++ b/CONTRIBUTING.md") != std::string::npos ||
        preview.str().find("+++ b/SECURITY.md") != std::string::npos ||
        std::filesystem::file_size(empty / "CONTRIBUTING.md") != 4 ||
        std::filesystem::exists(empty / "SECURITY.md") ||
        std::filesystem::exists(empty / ".github") || std::filesystem::exists(empty / "CODE_OF_CONDUCT.md") ||
        repoready::cli::run({"init", path}, created, errors) != kExitSuccess ||
        std::filesystem::exists(empty / "SECURITY.md") ||
        std::filesystem::file_size(empty / "CONTRIBUTING.md") != 4 ||
        !std::filesystem::exists(empty / ".github/PULL_REQUEST_TEMPLATE.md") ||
        !std::filesystem::exists(empty / ".github/ISSUE_TEMPLATE/feature_request.md") ||
        !std::filesystem::exists(empty / ".github/ISSUE_TEMPLATE/bug_report.md") ||
        !std::filesystem::exists(empty / "CODE_OF_CONDUCT.md") ||
        repoready::cli::run({"init", path}, repeated, errors) != kExitSuccess ||
        repeated.str() != "No files to create.\n") {
        std::cerr << "init failed: " << errors.str();
        ++failures;
    }
    for (const std::string name : {"CODE_OF_CONDUCT.md", ".github/PULL_REQUEST_TEMPLATE.md",
             ".github/ISSUE_TEMPLATE/feature_request.md", ".github/ISSUE_TEMPLATE/bug_report.md"}) {
        std::ifstream file(empty / name, std::ios::binary);
        std::string line, additions;
        int lines = 0;
        while (std::getline(file, line)) {
            additions += "+" + line + "\n";
            ++lines;
        }
        const std::string diff = "--- /dev/null\n+++ b/" + name + "\n@@ -0,0 +1," +
            std::to_string(lines) + " @@\n" + additions;
        if (!lines || preview.str().find(diff) == std::string::npos) {
            std::cerr << "Preview and created file differ for " << name << '\n';
            ++failures;
        }
    }
    std::ostringstream unchanged;
    if (repoready::cli::run({"init", path, "--dry-run"}, unchanged, errors) != kExitSuccess ||
        unchanged.str().find("+++ b/") != std::string::npos ||
        unchanged.str().find("No files to create.") == std::string::npos) {
        std::cerr << "Repeated preview must skip all templates\n";
        ++failures;
    }
    std::filesystem::remove_all(empty);

    // Characters outside the Windows ANSI code page must work: Polish and Cyrillic letters.
    auto unicode = std::filesystem::temp_directory_path()
        / std::filesystem::path(u8"repoready_\u017c\u00f3\u0142\u0107_\u043f");
    unicode += std::to_string(stamp);
    std::filesystem::create_directories(unicode);
    const std::string unicodePath = utf8(unicode);
    const std::string unicodeReport = utf8(unicode / std::filesystem::path(u8"raport_\u0105.json"));
    expectExit({"scan", unicodePath, "--format", "json", "--output", unicodeReport}, kExitSuccess, "unicode paths");
    std::filesystem::remove_all(unicode);

    std::ostringstream out;
    std::ostringstream err;
    repoready::cli::run({"--version"}, out, err);
    if (out.str() != "RepoReady 0.2.0\n" || !err.str().empty()) {
        std::cerr << "--version: unexpected output\n";
        ++failures;
    }

    std::ostringstream json;
    repoready::cli::run({"scan", ".", "--format", "json"}, json, err);
    if (!json.str().starts_with("{\"schemaVersion\":1,")) {
        std::cerr << "--format json: unexpected output\n";
        ++failures;
    }

    return failures == 0 ? 0 : 1;
}
