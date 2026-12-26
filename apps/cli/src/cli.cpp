#include "cli.hpp"

#include <exception>
#include <filesystem>
#include <ostream>
#include <sstream>

#include "repoready/init.hpp"
#include "repoready/export.hpp"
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
    "  init <path> [--dry-run] Add missing community files\n"
    "  config <path>          Print rule definitions and disabled IDs as JSON\n"
    "  dashboard              Start the local dashboard and API\n"
    "  rules                  List analysis rules\n"
    "  version                Show the RepoReady version\n"
    "  help                   Show this help\n"
    "\n"
    "Scan options:\n"
    "  --format text|json|markdown|html  Output format (default: text)\n"
    "  --output <file>                Write the report to a new file\n"
    "  --no-config                    Ignore the .repoready file\n"
    "  --progress                     Show entry counts on stderr\n"
    "  --fail-on error|warning|info   Exit with code 1 on findings of this severity or higher\n";

void printResult(const ScanResult& result, std::ostream& out) {
    const auto findings = evaluate(result);
    const int value = score(findings);
    std::size_t errors = 0, warnings = 0;
    for (const auto& finding : findings) {
        if (finding.severity == "error") ++errors;
        if (finding.severity == "warning") ++warnings;
    }
    out << "RepoReady " << version() << "  |  Repository report\n"
        << "Score: " << value << "/100  [" << std::string(value / 5, '#')
        << std::string(20 - value / 5, '-') << "]\n"
        << errors << " errors   " << warnings << " warnings   "
        << findings.size() - errors - warnings << " info\n\n";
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
    for (const std::string& id : result.disabledRules) {
        out << "Disabled by .repoready: " << id << '\n';
    }
    out << (findings.empty() ? "\nNo findings.\n" : "\nFindings:\n");
    for (const Rule& rule : findings) {
        out << "  [" << rule.severity << "] " << rule.id << ": " << rule.description << '\n'
            << "    Path: " << rule.path << '\n'
            << "    Fix: " << rule.resolution << '\n';
    }
    if (result.truncated) {
        out << "Warning: entry limit reached, results are incomplete.\n";
    }
}

std::filesystem::path pathFromUtf8(std::string_view text) {
    return std::filesystem::path(std::u8string(text.begin(), text.end()));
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
    std::string_view output;
    int failOn = 0;
    ScanOptions options;
    std::vector<std::string_view> pairs;  // options that take a value
    for (std::size_t i = 2; i < args.size(); ++i) {
        if (args[i] == "--progress" && !options.onProgress) {
            options.onProgress = [&err](std::size_t n) {
                err << "\rScanned " << n << " entries" << std::flush;
            };
        } else if (args[i] == "--no-config" && options.useConfig) {
            options.useConfig = false;
        } else {
            pairs.push_back(args[i]);
        }
    }
    bool valid = args.size() >= 2 && pairs.size() % 2 == 0;
    for (std::size_t i = 0; valid && i < pairs.size(); i += 2) {
        if (pairs[i] == "--format" && format.empty() && (pairs[i + 1] == "text" || pairs[i + 1] == "json"
                                                        || pairs[i + 1] == "markdown" || pairs[i + 1] == "html")) {
            format = pairs[i + 1];
        } else if (pairs[i] == "--output" && output.empty() && !pairs[i + 1].empty()) {
            output = pairs[i + 1];
        } else if (pairs[i] == "--fail-on" && failOn == 0 && severityRank(pairs[i + 1]) > 0) {
            failOn = severityRank(pairs[i + 1]);
        } else {
            valid = false;
        }
    }
    if (!valid) {
        err << "Error: usage is 'repoready scan <path> [--format text|json|markdown|html] [--output <file>] [--fail-on error|warning|info] [--no-config] [--progress]'.\n";
        return kExitUsageError;
    }
    try {
        if (options.onProgress) err << "Scanning..." << std::flush;
        const ScanResult result = scanRepository(pathFromUtf8(args[1]), options);
        if (options.onProgress) err << (result.truncated ? " (limit reached)\n" : " (done)\n");
        std::ostringstream buffer;
        std::ostream& report = output.empty() ? out : buffer;
        if (format == "json") {
            report << toJson(result) << '\n';
        } else if (format == "markdown") {
            report << toMarkdown(result);
        } else if (format == "html") {
            report << toHtml(result);
        } else {
            printResult(result, report);
        }
        if (!output.empty()) {
            writeNewFile(pathFromUtf8(output), buffer.str());
        } else if (!report.flush()) {
            err << "Error: cannot write the report.\n";
            return kExitUsageError;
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
    if (command == "dashboard" && args.size() == 1) return launchDashboard();
    if (command == "config") {
        if (args.size() != 2 || args[1].empty()) {
            err << "Error: usage is 'repoready config <path>'.\n";
            return kExitUsageError;
        }
        try {
            out << configJson(pathFromUtf8(args[1])) << '\n';
            return kExitSuccess;
        } catch (const std::exception& error) {
            err << "Error: " << error.what() << '\n';
            return kExitUsageError;
        }
    }

    if (command == "init") {
        if (args.size() < 2 || args.size() > 3 || args[1].empty() ||
            args[1].starts_with("--") || (args.size() == 3 && args[2] != "--dry-run")) {
            err << "Error: usage is 'repoready init <path> [--dry-run]'.\n";
            return kExitUsageError;
        }
        try {
            const bool preview = args.size() == 3;
            const auto paths = initRepository(pathFromUtf8(args[1]), preview);
            for (const auto& path : paths) {
                out << (preview ? "Would create " : "Created ") << path << '\n';
            }
            if (paths.empty()) out << "No files to create.\n";
            else if (!preview) out << "Review the templates and fill in contact details.\n";
            return kExitSuccess;
        } catch (const std::exception& error) {
            err << "Error: " << error.what() << '\n';
            return kExitUsageError;
        }
    }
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
