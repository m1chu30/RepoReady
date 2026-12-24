#include "repoready/rules.hpp"

#include <array>

namespace repoready {
namespace {

constexpr std::array<Rule, 2> kRules{{
    {"DOC001", "warning", "README is missing", "README.md",
     "Add a README with installation and usage instructions.",
     "Contributors need to know what the project does and how to run it.",
     [](const ScanResult& result) { return !result.hasReadme; }},
    {"DOC002", "warning", "LICENSE is missing", "LICENSE",
     "Choose a license and add it to the repository root.",
     "Without a license, others have no clear permission to reuse the code.",
     [](const ScanResult& result) { return !result.hasLicense; }},
}};

}  // namespace

std::span<const Rule> allRules() noexcept {
    return kRules;
}

std::vector<Rule> evaluate(const ScanResult& result) {
    std::vector<Rule> findings;
    for (const Rule& rule : kRules) {
        if (rule.isViolated(result)) {
            findings.push_back(rule);
        }
    }
    return findings;
}

}  // namespace repoready
