#pragma once

#include <span>
#include <string_view>
#include <vector>

#include "repoready/scanner.hpp"

namespace repoready {

struct Rule {
    std::string_view id;
    std::string_view severity;
    std::string_view description;
    std::string_view path;
    std::string_view resolution;
    std::string_view explanation;
    bool (*isViolated)(const ScanResult&);
};

// All rules known to the engine.
std::span<const Rule> allRules() noexcept;

// One entry per finding. Paths may point into result, so keep it alive.
std::vector<Rule> evaluate(const ScanResult& result);

}  // namespace repoready
