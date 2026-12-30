#include "npm.hpp"
#include "readme.hpp"

#include <charconv>
#include <cstdio>
#include <fstream>
#include <optional>
#include <set>
#include <sstream>
#include <string_view>
#include <utility>

namespace repoready {
namespace {
namespace fs = std::filesystem;
using View = std::string_view;
using Names = std::set<std::string, std::less<>>;

std::optional<std::string> readSmallFile(const fs::path& path) {
    std::error_code ec;
    if (!fs::is_regular_file(fs::symlink_status(path, ec))) return {};
    const auto size = fs::file_size(path, ec);
    if (ec || size > 256 * 1024) return {};
    std::ifstream input(path, std::ios::binary);
    std::string data(static_cast<std::size_t>(size), '\0');
    if (!input.read(data.data(), static_cast<std::streamsize>(size)) || input.peek() != EOF) return {};
    if (data.starts_with("\xEF\xBB\xBF")) data.erase(0, 3);
    return data;
}

// Consume the whole JSON document, keeping only names from the root scripts
// object. Unrecognized or ambiguous manifests do not justify a warning.
class Manifest {
    View rest;
    enum class Context { root, scripts, dependencies, other };
    Names names, tools;

    bool take(char c) {
        if (rest.empty() || rest.front() != c) return false;
        rest.remove_prefix(1);
        return true;
    }
    void whitespace() {
        while (!rest.empty() && View(" \t\r\n").find(rest.front()) != View::npos) rest.remove_prefix(1);
    }
    bool string(std::string& value) {
        if (!take('"')) return false;
        while (!rest.empty()) {
            if (take('"')) return true;
            if (take('\\')) {
                if (take('u')) {
                    if (rest.size() < 4) return false;
                    unsigned int code = 0;
                    const auto end = rest.data() + 4;
                    if (std::from_chars(rest.data(), end, code, 16).ptr != end) return false;
                    rest.remove_prefix(4);
                    // Only ASCII keys can match supported npm command names.
                    value += code < 128 ? static_cast<char>(code) : '\x7f';
                } else {
                    constexpr View escapes = "\"\\/bfnrt";
                    if (rest.empty()) return false;
                    const auto pos = escapes.find(rest.front());
                    if (pos == View::npos) return false;
                    value += "\"\\/\b\f\n\r\t"[pos];
                    rest.remove_prefix(1);
                }
            } else {
                if (static_cast<unsigned char>(rest.front()) < 32) return false;
                value += rest.front();
                rest.remove_prefix(1);
            }
        }
        return false;
    }
    bool digits() {
        const auto start = rest.size();
        while (!rest.empty() && rest.front() >= '0' && rest.front() <= '9') rest.remove_prefix(1);
        return rest.size() != start;
    }
    bool value(unsigned depth) {
        if (depth > 48 || rest.empty()) return false;
        if (rest.front() == '{') return object(Context::other, depth);
        if (take('[')) {
            whitespace();
            if (take(']')) return true;
            do {
                whitespace();
                if (!value(depth + 1)) return false;
                whitespace();
            } while (take(','));
            return take(']');
        }
        if (rest.front() == '"') {
            std::string ignored;
            return string(ignored);
        }
        for (const View word : {"true", "false", "null"}) {
            if (rest.starts_with(word)) {
                rest.remove_prefix(word.size());
                return true;
            }
        }
        take('-');
        if (!take('0') && !digits()) return false;
        if (take('.') && !digits()) return false;
        if (take('e') || take('E')) {
            if (!take('+')) take('-');
            if (!digits()) return false;
        }
        return true;
    }
    bool object(Context context, unsigned depth) {
        if (!take('{')) return false;
        whitespace();
        if (take('}')) return true;
        Names keys;
        do {
            whitespace();
            std::string key;
            if (!string(key) || !keys.insert(key).second) return false;
            whitespace();
            if (!take(':')) return false;
            whitespace();
            if (context == Context::root && key == "workspaces") return false;
            if (context == Context::root && key == "scripts") {
                if (!object(Context::scripts, depth + 1)) return false;
            } else if (context == Context::root && rest.starts_with('{') &&
                       (key == "dependencies" || key == "devDependencies" ||
                        key == "optionalDependencies" || key == "peerDependencies")) {
                if (!object(Context::dependencies, depth + 1)) return false;
            } else if (context == Context::scripts) {
                std::string ignored;
                if (!string(ignored)) return false;
                names.insert(key);
            } else {
                if (context == Context::dependencies) tools.insert(key.substr(key.rfind('/') + 1));
                if (!value(depth + 1)) return false;
            }
            whitespace();
        } while (take(','));
        return take('}');
    }

public:
    const Names& possibleTools() const { return tools; }
    explicit Manifest(View text) : rest(text) {}
    std::optional<Names> scripts() {
        whitespace();
        if (!object(Context::root, 0)) return {};
        whitespace();
        if (!rest.empty()) return {};
        return std::move(names);
    }
};

View trim(View line) {
    const auto start = line.find_first_not_of(" \t\r");
    if (start == View::npos) return {};
    return line.substr(start, line.find_last_not_of(" \t\r") - start + 1);
}

struct Invocation { View manager, name; };

Invocation parseRun(View command) {
    command = trim(command);
    if (command.starts_with("$ ")) command = trim(command.substr(2));
    const auto manager = command.substr(0, command.find_first_of(" \t"));
    if (manager != "npm" && manager != "pnpm" && manager != "yarn" && manager != "bun") return {};
    command = trim(command.substr(manager.size()));
    if (!command.starts_with("run ") && !command.starts_with("run\t")) return {};
    command = trim(command.substr(4));
    const auto name = command.substr(0, command.find_first_of(" \t"));
    constexpr View chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._:-";
    if (name.empty() || name.size() > 96 || name.starts_with('-') || name.find_first_not_of(chars) != View::npos)
        return {};
    const auto suffix = trim(command.substr(name.size()));
    if (!suffix.empty() && !suffix.starts_with("#") && !suffix.starts_with("-- ")) return {};
    if (suffix.starts_with("-- ") && suffix.find_first_of("&|;<>$`") != View::npos) return {};
    if (manager == "bun" && name.find('.') != View::npos) return {};  // May be a file.
    return {manager, name};
}

// A changed working directory makes subsequent bare commands ambiguous.
// Skip such instructions instead of trying to interpret the shell.
std::string inspect(View markdown, const Names& scripts, const Names& tools, bool workspace, bool defaultStart) {
    std::istringstream input{std::string(markdown)};
    std::string raw, previous, fence, missing;
    Names seen;
    std::size_t section = 0;
    bool shell = false;
    bool comment = false;
    for (int line = 1; std::getline(input, raw); ++line) {
        const auto text = trim(raw);
        if (comment || text.find("<!--") != View::npos) {
            comment = text.find("-->") == View::npos;
            continue;
        }
        if (fence.empty()) {
            const bool underline = !previous.empty() && text.size() >= 3 &&
                (text.front() == '=' || text.front() == '-') && text.find_first_not_of(text.front()) == View::npos;
            const auto hashes = text.find_first_not_of('#');
            if (underline || (hashes >= 1 && hashes <= 6 && text[hashes] == ' ')) {
                const auto level = underline ? (text.front() == '=' ? 1u : 2u) : hashes;
                std::string title = underline ? previous : std::string(text.substr(level));
                for (auto& c : title) if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
                if (section >= level) section = 0;
                if (!section && (isInstallHeading(title) || isUsageHeading(title))) section = level;
                previous.clear();
                continue;
            }
            previous = text;
            if (text.starts_with("~~~") || text.starts_with("```")) {
                const auto n = text.find_first_not_of(text.front());
                fence = text.substr(0, n);
                const auto lang = trim(text.substr(fence.size()));
                shell = lang.empty() || lang == "sh" || lang == "bash" || lang == "shell" ||
                    lang == "console" || lang == "zsh" || lang == "powershell" || lang == "ps1";
                previous.clear();
                continue;
            }
        } else if (text.starts_with(fence) && text.find_first_not_of(fence.front()) == View::npos) {
            fence.clear();
            continue;
        } else if (!shell) {
            continue;
        }
        if (!section) continue;
        if (text.find("cd ") != View::npos || text.find("cd\t") != View::npos ||
            text.find("pushd ") != View::npos || text.find("Set-Location ") != View::npos) return {};
        auto check = [&](View command) {
            const auto [manager, name] = parseRun(command);
            if (name.empty() || scripts.contains(name) || seen.size() >= 32) return;
            if (manager == "npm") {
                if (name == "env" || name == "restart" || (name == "start" && defaultStart)) return;
            } else if (workspace || tools.contains(name)) {
                return;
            }
            const auto invocation = std::string(manager) + " run " + std::string(name);
            if (!seen.insert(invocation).second) return;
            if (missing.empty()) missing = "No matching script in package.json: ";
            else missing += ", ";
            missing += invocation + " (README line " + std::to_string(line) + ")";
        };
        check(text);
        if (!fence.empty()) continue;
        View rest = text;
        while (!rest.empty()) {
            const auto start = rest.find('`');
            if (start == View::npos) break;
            rest.remove_prefix(start + 1);
            const auto end = rest.find('`');
            if (end == View::npos) break;
            check(rest.substr(0, end));
            rest.remove_prefix(end + 1);
        }
    }
    return missing;
}
}  // namespace

void checkNpmScripts(const fs::path& root, const fs::path& manifest, ScanResult& result) {
    const fs::path readme = root / result.analyzedReadme;
    auto ext = readme.extension().string();
    for (char& c : ext) if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
    if (ext != ".md" && ext != ".markdown") return;
    const auto markdown = readSmallFile(readme);
    if (!markdown || markdown->find("run") == std::string::npos) return;
    const auto json = readSmallFile(manifest);
    if (!json) return;
    Manifest parsed(*json);
    auto scripts = parsed.scripts();
    if (!scripts) return;
    // npm may supply a default start script when server.js is present.
    std::error_code ec;
    const auto present = [&](const char* path) {
        return fs::symlink_status(root / path, ec).type() != fs::file_type::not_found;
    };
    const bool workspace = present("pnpm-workspace.yaml") || present("pnpm-workspace.yml");
    result.missingScripts = inspect(*markdown, *scripts, parsed.possibleTools(), workspace, present("server.js"));
}

}  // namespace repoready
