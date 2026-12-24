#include "repoready/rules.hpp"

#include <array>

namespace repoready {
namespace {

constexpr std::array<Rule, 7> kRules{{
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
     [](const ScanResult& result) { return !result.analyzedReadme.empty() && !result.hasInstallSection; }},
    {"DOC006", "info", "README has no usage section", "README.md",
     "Add a heading such as Usage or Examples.",
     "Readers need to see how to use the project.",
     [](const ScanResult& result) { return !result.analyzedReadme.empty() && !result.hasUsageSection; }},
    {"SEC001", "warning", "Environment file found", ".env",
     "Check that the file is not committed and rotate any exposed secrets.",
     "Environment files often contain passwords or tokens.",
     [](const ScanResult& result) { return !result.envFiles.empty(); }},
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
        if (!rule.isViolated(result)) {
            continue;
        }
        if (rule.id == "DOC005" || rule.id == "DOC006") {
            Rule finding = rule;
            finding.path = result.analyzedReadme;
            findings.push_back(finding);
            continue;
        }
        if (rule.id != "SEC001") {
            findings.push_back(rule);
            continue;
        }
        for (const std::string& file : result.envFiles) {
            Rule finding = rule;
            finding.path = file;
            findings.push_back(finding);
        }
    }
    return findings;
}

}  // namespace repoready
