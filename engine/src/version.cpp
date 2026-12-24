#include "repoready/version.hpp"

namespace repoready {

    std::string_view version() noexcept {
        return REPOREADY_VERSION;
    }

}  // namespace repoready