#include "config.hpp"

#include <fstream>
#include <sstream>
#include <stdexcept>
#include <system_error>

#include "repoready/rules.hpp"

namespace repoready {
namespace {

constexpr std::uintmax_t kMaxConfigBytes = 16 * 1024;

std::string trim(const std::string& text) {
    const std::size_t first = text.find_first_not_of(" \t\r");
    if (first == std::string::npos) {
        return {};
    }
    return text.substr(first, text.find_last_not_of(" \t\r") - first + 1);
}

bool isRule(const std::string& id) {
    for (const Rule& rule : allRules()) {
        if (rule.id == id) {
            return true;
        }
    }
    return false;
}

}  // namespace

std::set<std::string> loadDisabledRules(const std::filesystem::path& root) {
    const std::filesystem::path file = root / ".repoready";
    std::error_code error;
    const std::filesystem::file_type type = std::filesystem::symlink_status(file, error).type();
    if (type == std::filesystem::file_type::not_found) {
        return {};
    }
    // Links are not followed, so the configuration cannot come from outside the repository.
    if (error || type != std::filesystem::file_type::regular
        || std::filesystem::file_size(file, error) > kMaxConfigBytes || error) {
        throw std::invalid_argument(".repoready must be a regular file of at most 16 KiB");
    }
    std::ifstream input(file, std::ios::binary);
    if (!input) {
        throw std::invalid_argument(".repoready cannot be read");
    }

    std::set<std::string> disabled;
    std::string line;
    for (int number = 1; std::getline(input, line); ++number) {
        if (number == 1 && line.starts_with("\xEF\xBB\xBF")) {
            line.erase(0, 3);
        }
        line = trim(line.substr(0, line.find('#')));
        if (line.empty()) {
            continue;
        }
        const std::size_t equals = line.find('=');
        const std::string where = " in .repoready line " + std::to_string(number);
        if (equals == std::string::npos || trim(line.substr(0, equals)) != "disable") {
            throw std::invalid_argument("expected 'disable = RULE'" + where);
        }
        const auto list = trim(line.substr(equals + 1));
        if (list.empty() || list.back() == ',') throw std::invalid_argument("missing rule ID" + where);
        std::istringstream values(list);
        std::string value;
        while (std::getline(values, value, ',')) {
            const std::string id = trim(value);
            if (!isRule(id)) {
                throw std::invalid_argument("unknown rule ID" + where);
            }
            disabled.insert(id);
        }
    }
    return disabled;
}

}  // namespace repoready
