#pragma once

#include <filesystem>
#include <optional>
#include <set>
#include <string>

namespace repoready {

// Returns which of the given relative paths are tracked by Git, or nothing if
// that cannot be determined. Reads .git/index and never runs Git.
std::optional<std::set<std::string>> findTracked(const std::filesystem::path& root,
                                                 const std::set<std::string>& paths);

}  // namespace repoready
