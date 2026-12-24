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
