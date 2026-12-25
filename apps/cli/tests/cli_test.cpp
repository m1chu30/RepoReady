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

    // An empty directory has warnings and notes, but no errors.
    const auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
    const auto empty = std::filesystem::temp_directory_path() / ("repoready_cli_" + std::to_string(stamp));
    std::filesystem::create_directories(empty);
    const std::string path = empty.string();
    using repoready::cli::kExitFindings;
    expectExit({"scan", path}, kExitSuccess, "findings without --fail-on");
    expectExit({"scan", path, "--fail-on", "error"}, kExitSuccess, "no errors");
    expectExit({"scan", path, "--fail-on", "warning"}, kExitFindings, "warnings");
    expectExit({"scan", path, "--fail-on", "info", "--format", "json"}, kExitFindings, "both options");
    expectExit({"scan", path, "--fail-on", "low"}, kExitUsageError, "unknown severity");
    expectExit({"scan", path, "--format", "json", "--format", "json"}, kExitUsageError, "repeated option");
    expectExit({"scan", path, "--format", "markdown"}, kExitSuccess, "markdown");
    const std::string report = (empty / "report.html").string();
    expectExit({"scan", path, "--format", "html", "--output", report}, kExitSuccess, "output file");
    expectExit({"scan", path, "--output", report}, kExitUsageError, "no overwrite");
    if (!std::filesystem::exists(report) || std::filesystem::file_size(report) == 0) {
        std::cerr << "--output: report not written\n";
        ++failures;
    }
    std::ofstream(empty / ".repoready") << "disable = DOC001, DOC002\n";
    expectExit({"scan", path, "--fail-on", "warning"}, kExitSuccess, "disabled rules");
    expectExit({"scan", path, "--no-config", "--fail-on", "warning"}, kExitFindings, "--no-config");
    std::filesystem::remove_all(empty);

    std::ostringstream out;
    std::ostringstream err;
    repoready::cli::run({"--version"}, out, err);
    if (out.str() != "RepoReady 0.1.0\n" || !err.str().empty()) {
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
