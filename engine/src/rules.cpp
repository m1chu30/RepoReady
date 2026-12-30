#include "repoready/rules.hpp"

#include <array>

namespace repoready {
namespace {

constexpr std::array<Rule, 17> kRules{{
    {"DOC001", "warning", "README is missing", "README.md",
     "Add a README with installation and usage instructions.",
     "Contributors need to know what the project does and how to run it.",
     [](const ScanResult& result) { return !result.hasReadme; }},
    {"DOC002", "warning", "LICENSE is missing", "LICENSE",
     "Choose a license and add it to the repository root.",
     "Without a license, others have no clear permission to reuse the code.",
     [](const ScanResult& result) { return !result.hasLicense; }},
    {"DOC003", "info", "CONTRIBUTING is missing", "CONTRIBUTING.md",
     "Describe how to set up the project and submit changes.",
     "Clear steps make a first contribution easier.",
     [](const ScanResult& result) { return !result.hasContributing; }},
    {"DOC004", "info", "Security policy is missing", "SECURITY.md",
     "Explain how to report a vulnerability privately.",
     "Reporters need a safe channel other than a public issue.",
     [](const ScanResult& result) { return !result.hasSecurityPolicy; }},
    {"DOC005", "info", "README has no installation section", "README.md",
     "Add a heading such as Installation or Getting started.",
     "Contributors need to know how to set up the project.",
     [](const ScanResult& result) { return !result.analyzedReadme.empty() && !result.hasEmptyReadme && !result.hasInstallSection; }},
    {"DOC006", "info", "README has no usage section", "README.md",
     "Add a heading such as Usage or Examples.",
     "Readers need to see how to use the project.",
     [](const ScanResult& result) { return !result.analyzedReadme.empty() && !result.hasEmptyReadme && !result.hasUsageSection; }},
    {"DOC007", "info", "Code of conduct is missing", "CODE_OF_CONDUCT.md",
     "Add a code of conduct that explains expected behavior.",
     "Contributors need to know how people are expected to treat each other.",
     [](const ScanResult& result) { return !result.hasCodeOfConduct; }},
    {"DOC008", "warning", "README links to a missing file", "README.md",
     "Fix the link or add the missing file.",
     "Broken links stop readers from finding documentation.",
     [](const ScanResult& result) { return !result.brokenLinks.empty(); }},
    {"DOC009", "warning", "README is empty", "README.md",
     "Describe your project, setup and first example.",
     "An empty README gives contributors no starting point.",
     [](const ScanResult& result) { return result.hasEmptyReadme; }},
    {"DOC010", "warning", "Check README script references", "README.md",
     "Check the README commands. Correct outdated names or add the intended scripts to package.json.",
     "The commands may fail unless they intentionally run a binary instead of a package script.",
     [](const ScanResult& result) { return !result.missingScripts.empty(); }},
    {"CFG001", "info", "Missing root .gitignore", ".gitignore",
     "Ignore generated files and local settings such as .env.",
     "A shared ignore file helps keep local artifacts out of commits.",
     [](const ScanResult& result) { return !result.hasGitignore && !result.languages.empty() && !result.truncated; }},
    {"CI001", "info", "No CI configuration found", ".github/workflows",
     "Add a workflow that builds and tests the project on every pull request.",
     "Automated checks catch problems before changes are merged.",
     [](const ScanResult& result) {
         return !result.hasCi && (!result.languages.empty() || !result.buildSystems.empty());
     }},
    {"CI002", "info", "CI does not appear to run tests", ".github/workflows",
     "Add a test step to the CI configuration.",
     "A build without tests does not show that the project still works.",
     [](const ScanResult& result) { return result.hasCi && !result.hasCiTests; }},
    {"CI003", "info", "No CMake build detected in CI", ".github/workflows",
     "Build the configured project before running tests.",
     "Configuring CMake alone does not compile the project.",
     [](const ScanResult& result) { return result.hasCi && result.buildSystems.contains("CMake") && !result.hasCiBuild; }},
    {"SEC001", "warning", "Environment file found", ".env",
     "Check that the file is not committed and rotate any exposed secrets.",
     "Environment files often contain passwords or tokens.",
     [](const ScanResult& result) { return !result.envFiles.empty(); }},
    {"SEC002", "error", "Environment file is tracked by Git", ".env",
     "Remove it with 'git rm --cached', add it to .gitignore and rotate any secrets.",
     "Committed secrets stay in the history and reach everyone with a copy.",
     [](const ScanResult& result) { return !result.trackedEnvFiles.empty(); }},
    {"SEC003", "info", "Local environment file is not tracked", ".env",
     "Make sure .gitignore covers it.",
     "An ignored file is safe from accidental commits, an unlisted one is not.",
     [](const ScanResult& result) { return !result.untrackedEnvFiles.empty(); }},
}};

}  // namespace

std::span<const Rule> allRules() noexcept {
    return kRules;
}

int score(const std::vector<Rule>& findings) noexcept {
    int value = 100;
    for (const Rule& rule : findings) {
        value -= rule.severity == "error" ? 20 : rule.severity == "warning" ? 10 : 5;
        if (value <= 0) {
            return 0;
        }
    }
    return value;
}

std::vector<Rule> evaluate(const ScanResult& result) {
    std::vector<Rule> findings;
    for (const Rule& rule : kRules) {
        if (result.disabledRules.contains(std::string(rule.id)) || !rule.isViolated(result)) {
            continue;
        }
        Rule finding = rule;
        const auto addEach = [&](const std::set<std::string>& paths) {
            for (const std::string& path : paths) {
                finding.path = path;
                findings.push_back(finding);
            }
        };
        if (rule.id == "SEC001") {
            addEach(result.envFiles);
        } else if (rule.id == "SEC002") {
            addEach(result.trackedEnvFiles);
        } else if (rule.id == "SEC003") {
            addEach(result.untrackedEnvFiles);
        } else if (rule.id == "DOC008") {
            addEach(result.brokenLinks);
        } else if (rule.id == "DOC010") {
            finding.path = result.analyzedReadme;
            finding.description = result.missingScripts;
            findings.push_back(finding);
        } else {
            if (rule.id == "DOC005" || rule.id == "DOC006" || rule.id == "DOC009") {
                finding.path = result.analyzedReadme;
            }
            findings.push_back(finding);
        }
    }
    return findings;
}

}  // namespace repoready
