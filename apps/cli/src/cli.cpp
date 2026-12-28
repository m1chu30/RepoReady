#include "cli.hpp"

#include <algorithm>
#include <exception>
#include <chrono>
#include <iomanip>
#include <cstdlib>
#include <filesystem>
#include <ostream>
#include <sstream>
#include <stdexcept>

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

void printResult(const ScanResult& result, std::ostream& out, bool interactive, double elapsed) {
    const auto findings = evaluate(result);
    const int value = score(findings);
#ifdef _MSC_VER
    std::size_t length = 0;
    const bool color = interactive && getenv_s(&length, nullptr, 0, "NO_COLOR") == 0 && length == 0;
#else
    const bool color = interactive && !std::getenv("NO_COLOR");
#endif
    const char* green = color ? "\033[92m" : "";
    const char* amber = color ? "\033[93m" : "";
    const char* red = color ? "\033[91m" : "";
    const char* reset = color ? "\033[0m" : "";
    const bool partial = result.truncated || result.unreadableEntries != 0;
    const auto category = [&](std::string_view label, std::string_view prefix) {
        int count = 0;
        bool error = false;
        for (const auto& issue : findings) {
            if (!issue.id.starts_with(prefix)) continue;
            ++count;
            error = error || issue.severity == "error";
        }
        bool enabled = false;
        for (const auto& rule : allRules()) {
            if (rule.id.starts_with(prefix) && !result.disabledRules.contains(std::string(rule.id))) enabled = true;
        }
        const bool ok = enabled && !count && !partial;
        out << (error ? red : ok ? green : amber) << (ok ? (interactive ? "✓ " : "+ ") : "! ")
            << reset << std::left << std::setw(26) << label;
        if (count) out << count << (count == 1 ? " issue" : " issues");
        else out << (!enabled ? "Disabled" : partial ? "Incomplete" : "OK");
        out << '\n';
    };
    out << "\nRepoReady " << version() << "  |  Repository report\n\n";
    category("Repository structure", "CFG");
    category("Documentation", "DOC");
    category("Security hygiene", "SEC");
    category("CI/CD configuration", "CI");
    out << "\nOverall score: " << (partial || value < 80 ? amber : green) << value << "%  ";
    for (int i = 0; i < 40; ++i) {
        if (i == value * 40 / 100) out << (color ? "\033[90m" : "");
        out << (interactive ? (i < value * 40 / 100 ? "━" : "─") : (i < value * 40 / 100 ? "#" : "-"));
    }
    out << reset << '\n';
    std::size_t errors = 0, warnings = 0;
    for (const auto& finding : findings) {
        if (finding.severity == "error") ++errors;
        if (finding.severity == "warning") ++warnings;
    }
    out << errors << " errors   " << warnings << " warnings   "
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
        std::string path(rule.path);
        for (char& c : path) if (static_cast<unsigned char>(c) < 32 || c == 127) c = '?';
        out << (rule.severity == "error" ? red : amber) << "  [" << rule.severity << "] "
            << reset << rule.id << ": " << rule.description << '\n'
            << "    Path: " << path << '\n'
            << "    Fix: " << rule.resolution << '\n';
    }
    if (result.truncated) {
        out << "Warning: entry limit reached, results are incomplete.\n";
    }
    if (interactive) {
        std::ostringstream timing;
        timing << std::fixed << std::setprecision(2) << elapsed;
        out << '\n' << (partial ? amber : green) << (partial ? "! Partial scan" : "✓ Scan completed")
            << " in " << timing.str() << "s" << reset << '\n';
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

int scanPathError(std::ostream& err, std::string_view reason) {
    err << "Error: " << reason << "\nQuote the entire path if it contains spaces.\n";
#ifdef _WIN32
    err << "Example: .\\repoready.exe scan \"C:\\My Projects\\demo\"\n";
#else
    err << "Example: ./repoready scan \"/path/to/my project\"\n";
#endif
    return kExitUsageError;
}

int runScan(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err, bool interactive) {
    if (args.size() < 2 || args[1].empty() || args[1].starts_with("--")) {
        return scanPathError(err, "Missing repository path. Specify a directory before any options.");
    }
    std::string_view format;
    std::string_view output;
    int failOn = 0;
    ScanOptions options;
    bool progress = false;
    std::vector<std::string_view> pairs;  // options that take a value
    for (std::size_t i = 2; i < args.size(); ++i) {
        if (args[i] == "--progress" && !progress) {
            progress = true;
        } else if (args[i] == "--no-config" && options.useConfig) {
            options.useConfig = false;
        } else {
            pairs.push_back(args[i]);
        }
    }
    bool valid = true;
    for (std::size_t i = 0; valid && i < pairs.size(); i += 2) {
        if (!pairs[i].starts_with("-")) {
            return scanPathError(err, "Unexpected extra argument. Provide exactly one repository path.");
        }
        if (i + 1 == pairs.size()) {
            valid = false;
            break;
        }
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
        const auto root = pathFromUtf8(args[1]);
        std::error_code error;
        if (std::filesystem::symlink_status(root, error).type() == std::filesystem::file_type::not_found) {
            return scanPathError(err, "Directory not found. Use an existing directory or check your working directory.");
        }
        interactive = interactive && output.empty() && (format.empty() || format == "text");
        if (interactive || progress) {
            err << "Analyzing repository..." << std::flush;
            options.onProgress = [&err](std::size_t n) {
                err << "\rAnalyzing repository... " << n << " entries" << std::flush;
            };
        }
        const auto start = std::chrono::steady_clock::now();
        const ScanResult result = scanRepository(root, options);
        const std::chrono::duration<double> elapsed = std::chrono::steady_clock::now() - start;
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
            printResult(result, report, interactive, elapsed.count());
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
        if (options.onProgress) err << '\n';
        err << "Error: " << exception.what() << '\n';
        return kExitUsageError;
    }
    return kExitSuccess;
}

void printPreview(const std::vector<InitEntry>& plan, std::ostream& out) {
    bool changes = false;
    for (const auto& entry : plan) {
        out << (entry.skipped ? "Skipped (already present) " : "Would create ") << entry.path << '\n';
        changes |= !entry.skipped;
    }
    if (!changes) out << "No files to create.\n";
    for (const auto& entry : plan) {
        if (entry.skipped) continue;
        auto text = entry.content;
        const auto lines = std::count(text.begin(), text.end(), '\n') + !text.ends_with('\n');
        out << "\n--- /dev/null\n+++ b/" << entry.path << "\n@@ -0,0 +1," << lines << " @@\n";
        while (!text.empty()) {
            const auto end = text.find('\n');
            out << '+' << text.substr(0, end) << '\n';
            if (end == text.npos) {
                out << "\\ No newline at end of file\n";
                break;
            }
            text.remove_prefix(end + 1);
        }
    }
}

}  // namespace

int run(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err, bool interactive) {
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
            const auto root = pathFromUtf8(args[1]);
            if (args.size() == 3) {
                printPreview(planInit(root), out);
                if (!out.flush()) throw std::runtime_error("Cannot write the preview.");
                return kExitSuccess;
            }
            const auto paths = initRepository(root, false);
            for (const auto& path : paths) out << "Created " << path << '\n';
            if (paths.empty()) out << "No files to create.\n";
            else out << "Review the templates and fill in contact details.\n";
            return kExitSuccess;
        } catch (const std::exception& error) {
            err << "Error: " << error.what() << '\n';
            return kExitUsageError;
        }
    }
    if (command == "scan") {
        return runScan(args, out, err, interactive);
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
