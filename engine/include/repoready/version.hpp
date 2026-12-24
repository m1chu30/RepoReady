#pragma once

#include <string_view>

namespace repoready {

	// Semantic version of the analysis engine.
	std::string_view version() noexcept;

}  // namespace repoready