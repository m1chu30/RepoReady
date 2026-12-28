#include "repoready/init.hpp"

#include "repoready/scanner.hpp"
#include <algorithm>
#include <sstream>
#include <cstdio>
#include <stdexcept>
#include <string_view>
#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#endif

namespace repoready {
namespace {
namespace fs = std::filesystem;

struct Template {
    const char* path;
    std::string_view content;
};

constexpr Template files[] = {
    {"CONTRIBUTING.md", R"(# Contributing

Check existing issues before starting work. Discuss large changes with the
maintainers first.

1. Fork the repository and create a branch.
2. Follow the setup instructions in the README and run the tests.
3. Add a test for your change and update any affected documentation.
4. Open a focused pull request with a summary and your test results.
)"},
    {"SECURITY.md", R"(# Security policy

## Reporting a vulnerability

Please contact [add a private reporting address] privately. Include the
affected version, impact and steps to reproduce. Omit passwords and personal
data. Avoid posting sensitive details in public issues.
)"},
    {"CODE_OF_CONDUCT.md", R"(# Code of conduct

Welcome newcomers and give constructive feedback. Critique ideas respectfully.
Harassment, discrimination and personal attacks are unacceptable.

## Reporting

Send concerns privately to [add a contact address]. Include relevant links
and describe what happened.
)"},
    {".github/ISSUE_TEMPLATE/bug_report.md", R"(---
name: Bug report
about: Describe unexpected behavior
---

## Steps to reproduce

1.

## Expected behavior

## Actual behavior

## Version and operating system

<!-- Remove private information from logs and screenshots. -->
)"},
    {".github/ISSUE_TEMPLATE/feature_request.md", R"(---
name: Feature request
about: Suggest an improvement
---

## What problem would this solve?

## Proposed behavior

## Alternatives considered
)"},
    {".github/PULL_REQUEST_TEMPLATE.md", R"(## What changed and why?

## Related issues

## How to verify

- [ ] I tested the change.
- [ ] I updated the documentation where needed.
)"}
};

bool directoryExists(const fs::path& path) {
    const auto status = fs::symlink_status(path);
    if (!fs::exists(status)) return false;
    bool valid = fs::is_directory(status);
#ifdef _WIN32
    valid = valid && !(GetFileAttributesW(path.c_str()) & FILE_ATTRIBUTE_REPARSE_POINT);
#endif
    if (!valid) throw std::invalid_argument("Expected a directory without links or junctions.");
    return true;
}

}  // namespace

void writeNewFile(const fs::path& path, std::string_view text) {
    // Exclusive creation also protects files added after the preview check.
#ifdef _WIN32
    std::FILE* file = nullptr;
    _wfopen_s(&file, path.c_str(), L"wbx");
#else
    std::FILE* file = std::fopen(path.c_str(), "wbx");
#endif
    if (!file) throw std::runtime_error("Cannot create " + path.filename().string());
    const auto written = std::fwrite(text.data(), 1, text.size(), file);
    if (std::fclose(file) != 0 || written != text.size())
        throw std::runtime_error("Incomplete write to " + path.filename().string());
}

std::vector<InitEntry> planInit(const fs::path& root) {
    if (root.empty()) throw std::invalid_argument("Missing repository path.");
    const auto base = fs::absolute(root);
    fs::path current = base.root_path();
    for (const auto& part : base.relative_path()) {
        current /= part;
        if (!directoryExists(current)) throw std::invalid_argument("Repository does not exist.");
    }
    const auto github = base / ".github";
    const auto issues = github / "ISSUE_TEMPLATE";
    directoryExists(github);
    directoryExists(issues);

    const auto scan = scanRepository(base, {.useConfig = false});
    if (scan.truncated || scan.unreadableEntries != 0) {
        throw std::runtime_error("Incomplete scan. No files created.");
    }
    std::vector<InitEntry> plan;
    for (const auto& item : files) {
        const fs::path relative(item.path);
        const auto target = base / relative;
        const bool skip = (relative == "CONTRIBUTING.md" && scan.hasContributing) ||
            (relative == "SECURITY.md" && scan.hasSecurityPolicy) ||
            (relative == "CODE_OF_CONDUCT.md" && scan.hasCodeOfConduct) ||
            fs::exists(fs::symlink_status(target));
        plan.push_back({item.path, skip ? std::string_view{} : item.content, skip});
    }
    return plan;
}

std::string unifiedDiff(const InitEntry& entry) {
    if (entry.skipped) return {};
    std::ostringstream out;
    auto text = entry.content;
    const auto lines = std::count(text.begin(), text.end(), '\n') + !text.ends_with('\n');
    out << "--- /dev/null\n+++ b/" << entry.path << "\n@@ -0,0 +1," << lines << " @@\n";
    while (!text.empty()) {
        const auto end = text.find('\n');
        out << '+' << text.substr(0, end) << '\n';
        if (end == text.npos) {
            out << "\\ No newline at end of file\n";
            break;
        }
        text.remove_prefix(end + 1);
    }
    return out.str();
}

static std::vector<std::string> createFiles(const fs::path& root, bool dryRun,
                                            const std::vector<InitEntry>& plan) {
    const auto base = fs::absolute(root);
    const auto github = base / ".github";
    const auto issues = github / "ISSUE_TEMPLATE";
    std::vector<std::string> result;
    for (const auto& item : plan) {
        if (item.skipped) continue;
        if (!dryRun) {
            const fs::path relative(item.path);
            const auto target = base / relative;
            if (relative.has_parent_path()) {
                if (!directoryExists(github)) fs::create_directory(github);
                directoryExists(github);
                if (target.parent_path() == issues && !directoryExists(issues)) {
                    fs::create_directory(issues);
                    directoryExists(issues);
                }
            }
            writeNewFile(target, item.content);
        }
        result.emplace_back(item.path);
    }
    return result;
}

std::vector<std::string> initRepository(const fs::path& root, bool dryRun) {
    return createFiles(root, dryRun, planInit(root));
}

std::vector<std::string> applyPreview(const fs::path& root, std::string_view expected,
                                      const std::vector<std::string_view>& selected) {
    auto plan = planInit(root);
    if (expected != initJson(plan)) throw std::invalid_argument("Preview changed. Refresh and retry.");
    // Only engine-owned paths and contents may reach the writer.
    std::erase_if(plan, [&](const InitEntry& item) {
        return item.skipped || std::find(selected.begin(), selected.end(), item.path) == selected.end();
    });
    if (plan.empty() || plan.size() != selected.size())
        throw std::invalid_argument("Invalid template selection.");
    return createFiles(root, false, plan);
}
}  // namespace repoready
