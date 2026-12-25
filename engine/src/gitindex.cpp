#include "gitindex.hpp"

#include <cstdint>
#include <fstream>
#include <iterator>
#include <map>
#include <system_error>

namespace repoready {
namespace {

namespace fs = std::filesystem;

constexpr std::uintmax_t kMaxIndexBytes = 64 * 1024 * 1024;
constexpr std::size_t kMaxNameBytes = 4096;
constexpr std::size_t kEntryHeader = 62;  // stat data, SHA-1 and flags
constexpr std::size_t kChecksum = 20;

std::string lower(std::string text) {
    for (char& c : text) {
        if (c >= 'A' && c <= 'Z') {
            c = static_cast<char>(c - 'A' + 'a');
        }
    }
    return text;
}

std::uint32_t byteAt(const std::string& data, std::size_t position) {
    return static_cast<unsigned char>(data[position]);
}

std::uint32_t bigEndian32(const std::string& data, std::size_t position) {
    return (byteAt(data, position) << 24) | (byteAt(data, position + 1) << 16)
        | (byteAt(data, position + 2) << 8) | byteAt(data, position + 3);
}

}  // namespace

std::optional<std::set<std::string>> findTracked(const fs::path& root, const std::set<std::string>& paths) {
    std::error_code error;
    // A .git file or link may point outside the repository, so it is not followed.
    const fs::path git = root / ".git";
    if (fs::symlink_status(git, error).type() != fs::file_type::directory) {
        return std::nullopt;
    }
    const fs::path file = git / "index";
    const fs::file_type type = fs::symlink_status(file, error).type();
    if (type == fs::file_type::not_found) {
        return std::set<std::string>{};  // nothing has been added yet
    }
    if (type != fs::file_type::regular || fs::file_size(file, error) > kMaxIndexBytes || error) {
        return std::nullopt;
    }
    std::ifstream input(file, std::ios::binary);
    const std::string data{std::istreambuf_iterator<char>(input), std::istreambuf_iterator<char>()};
    if (data.size() < 12 + kChecksum || !data.starts_with("DIRC")) {
        return std::nullopt;
    }
    const std::uint32_t version = bigEndian32(data, 4);
    const std::uint32_t count = bigEndian32(data, 8);
    if (version < 2 || version > 4) {
        return std::nullopt;
    }

    std::map<std::string, std::string> wanted;  // case-insensitive, as on Windows
    for (const std::string& path : paths) {
        wanted.emplace(lower(path), path);
    }

    const std::size_t end = data.size() - kChecksum;
    std::set<std::string> tracked;
    std::string name;
    std::size_t position = 12;
    for (std::uint32_t entry = 0; entry < count; ++entry) {
        if (position + kEntryHeader >= end) {
            return std::nullopt;
        }
        std::size_t cursor = position + kEntryHeader;
        if (version >= 3 && (byteAt(data, position + 60) & 0x40) != 0) {
            cursor += 2;  // extended flags
        }
        std::size_t keep = 0;
        if (version == 4) {
            // Names are stored as "drop N characters of the previous name, then append".
            std::uint32_t byte = byteAt(data, cursor++);
            std::size_t strip = byte & 127;
            while ((byte & 128) != 0 && cursor < end && strip <= kMaxNameBytes) {
                byte = byteAt(data, cursor++);
                strip = ((strip + 1) << 7) + (byte & 127);
            }
            if (strip > name.size()) {
                return std::nullopt;
            }
            keep = name.size() - strip;
        }
        const std::size_t terminator = data.find('\0', cursor);
        if (terminator == std::string::npos || terminator >= end || keep + terminator - cursor > kMaxNameBytes) {
            return std::nullopt;
        }
        name.resize(keep);
        name.append(data, cursor, terminator - cursor);
        position = version == 4 ? terminator + 1 : position + ((terminator - position + 8) / 8) * 8;

        if (const auto found = wanted.find(lower(name)); found != wanted.end()) {
            tracked.insert(found->second);
        }
    }
    // A split index keeps most entries in another file, so the answer would be incomplete.
    while (position + 8 <= end) {
        if (data.compare(position, 4, "link") == 0) {
            return std::nullopt;
        }
        position += 8 + static_cast<std::size_t>(bigEndian32(data, position + 4));
    }
    return tracked;
}

}  // namespace repoready
