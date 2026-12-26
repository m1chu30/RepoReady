#pragma once

#include <iosfwd>
#include <string_view>
#include <vector>

namespace repoready::cli {

inline constexpr int kExitSuccess = 0;
inline constexpr int kExitFindings = 1;  // --fail-on threshold reached
inline constexpr int kExitUsageError = 2;
int launchDashboard();

// Runs one CLI command. Arguments are UTF-8.
// Streams are injected so that tests can capture output.
int run(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err,
        bool interactive = false);

}  // namespace repoready::cli
