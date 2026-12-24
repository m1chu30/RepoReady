#include "cli.hpp"

#include <exception>
#include <filesystem>
#include <ostream>

#include "repoready/scanner.hpp"
#include "repoready/version.hpp"

namespace repoready::cli {
namespace {

constexpr std::string_view kUsage =
    "Usage: repoready <command>\n"
    "\n"
    "Commands:\n"
    "  scan <path>  Analyze repository structure (read-only)\n"
    "  version      Show the RepoReady version\n"
    "  help         Show this help\n";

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
    if (result.truncated) {
        out << "Warning: entry limit reached, results are incomplete.\n";
    }
}

}  // namespace

int run(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err) {
    if (args.empty()) {
        out << kUsage;
        return kExitSuccess;
    }

    const std::string_view command = args.front();

    if (command == "scan") {
        if (args.size() != 2) {
            err << "Error: usage is 'repoready scan <path>'.\n";
            return kExitUsageError;
        }
        try {
            printResult(scanRepository(std::filesystem::path(args[1])), out);
        } catch (const std::exception& exception) {
            err << "Error: " << exception.what() << '\n';
            return kExitUsageError;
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
