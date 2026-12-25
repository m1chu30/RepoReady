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
    "  scan <path> [options]  Analyze a repository (read-only)\n"
    "  rules                  List analysis rules\n"
    "  version                Show the RepoReady version\n"
    "  help                   Show this help\n"
    "\n"
    "Scan options:\n"
    "  --format text|json             Output format (default: text)\n"
    "  --fail-on error|warning|info   Exit with code 1 on findings of this severity or higher\n";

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
    const std::vector<Rule> findings = evaluate(result);
    out << "Score: " << score(findings) << "/100\n";
    out << "Findings:\n";
    for (const Rule& rule : findings) {
        out << "  [" << rule.severity << "] " << rule.id << ": " << rule.description << '\n'
            << "    Path: " << rule.path << '\n'
            << "    Fix: " << rule.resolution << '\n';
    }
    if (result.truncated) {
        out << "Warning: entry limit reached, results are incomplete.\n";
    }
}

// Higher is more severe. Zero means the text is not a severity.
int severityRank(std::string_view severity) {
    if (severity == "error") return 3;
    if (severity == "warning") return 2;
    if (severity == "info") return 1;
    return 0;
}

int runScan(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err) {
    std::string_view format;
    int failOn = 0;
    bool valid = args.size() >= 2 && args.size() % 2 == 0;
    for (std::size_t i = 2; valid && i < args.size(); i += 2) {
        if (args[i] == "--format" && format.empty() && (args[i + 1] == "text" || args[i + 1] == "json")) {
            format = args[i + 1];
        } else if (args[i] == "--fail-on" && failOn == 0 && severityRank(args[i + 1]) > 0) {
            failOn = severityRank(args[i + 1]);
        } else {
            valid = false;
        }
    }
    if (!valid) {
        err << "Error: usage is 'repoready scan <path> [--format text|json] [--fail-on error|warning|info]'.\n";
        return kExitUsageError;
    }
    try {
        const ScanResult result = scanRepository(std::filesystem::path(args[1]));
        if (format == "json") {
            out << toJson(result) << '\n';
        } else {
            printResult(result, out);
        }
        if (failOn > 0) {
            for (const Rule& finding : evaluate(result)) {
                if (severityRank(finding.severity) >= failOn) {
                    return kExitFindings;
                }
            }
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
