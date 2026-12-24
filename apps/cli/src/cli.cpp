#include "cli.hpp"

#include <exception>
#include <filesystem>
#include <ostream>

#include "repoready/report.hpp"
#include "repoready/rules.hpp"
#include "repoready/scanner.hpp"
#include "repoready/version.hpp"

namespace repoready::cli {
namespace {

constexpr std::string_view kUsage =
    "Usage: repoready <command>\n"
    "\n"
    "Commands:\n"
    "  scan <path> [--format text|json]  Analyze repository structure (read-only)\n"
    "  rules                             List analysis rules\n"
    "  version                           Show the RepoReady version\n"
    "  help                              Show this help\n";

void printResult(const ScanResult& result, std::ostream& out) {
    out << "Files: " << result.fileCount << '\n'
        << "Directories: " << result.directoryCount << '\n'
        << "Skipped links: " << result.skippedLinks << '\n'
        << "Unreadable entries: " << result.unreadableEntries << '\n'
        << "Languages:\n";
    for (const auto& [language, count] : result.languages) {
        out << "  " << language << ": " << count << '\n';
    }
    out << "Build systems:\n";
    for (const auto& system : result.buildSystems) {
        out << "  " << system << '\n';
    }
    out << "README: " << (result.hasReadme ? "found" : "missing") << '\n'
        << "LICENSE: " << (result.hasLicense ? "found" : "missing") << '\n';
    out << "Score: " << score(evaluate(result)) << "/100\n";
    out << "Findings:\n";
    for (const Rule& rule : evaluate(result)) {
        out << "  [" << rule.severity << "] " << rule.id << ": " << rule.description << '\n'
            << "    Path: " << rule.path << '\n'
            << "    Fix: " << rule.resolution << '\n';
    }
    if (result.truncated) {
        out << "Warning: entry limit reached, results are incomplete.\n";
    }
}

int runScan(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err) {
    const bool hasFormat = args.size() == 4 && args[2] == "--format"
        && (args[3] == "text" || args[3] == "json");
    if (args.size() != 2 && !hasFormat) {
        err << "Error: usage is 'repoready scan <path> [--format text|json]'.\n";
        return kExitUsageError;
    }
    try {
        const ScanResult result = scanRepository(std::filesystem::path(args[1]));
        if (hasFormat && args[3] == "json") {
            out << toJson(result) << '\n';
        } else {
            printResult(result, out);
        }
    } catch (const std::exception& exception) {
        err << "Error: " << exception.what() << '\n';
        return kExitUsageError;
    }
    return kExitSuccess;
}

}  // namespace

int run(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err) {
    if (args.empty()) {
        out << kUsage;
        return kExitSuccess;
    }

    const std::string_view command = args.front();

    if (command == "scan") {
        return runScan(args, out, err);
    }

    if (command == "rules" && args.size() == 1) {
        for (const Rule& rule : allRules()) {
            out << rule.id << " [" << rule.severity << "] " << rule.description << '\n';
        }
        return kExitSuccess;
    }

    const bool isHelp = command == "help" || command == "--help";
    const bool isVersion = command == "version" || command == "--version";

    if (!isHelp && !isVersion) {
        err << "Error: unknown command '" << command << "'.\n\n" << kUsage;
        return kExitUsageError;
    }

    if (args.size() > 1) {
        err << "Error: '" << command << "' does not accept arguments.\n";
        return kExitUsageError;
    }

    if (isHelp) {
        out << kUsage;
    } else {
        out << "RepoReady " << repoready::version() << '\n';
    }
    return kExitSuccess;
}

}  // namespace repoready::cli
