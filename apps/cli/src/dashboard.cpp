#include <cstdlib>
#include <cstdint>
#include <stdexcept>
#include <filesystem>
#include <iostream>
#include <string>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <process.h>
#else
#include <unistd.h>
#ifdef __APPLE__
#include <mach-o/dyld.h>
#endif
#endif

#include "cli.hpp"

namespace repoready::cli {
namespace {
namespace fs = std::filesystem;

// Resolve the installed binary, even when called via PATH or a symlink.
fs::path executablePath() {
#ifdef _WIN32
    std::wstring buffer(32768, L'\0');
    const auto length = GetModuleFileNameW(nullptr, buffer.data(), static_cast<DWORD>(buffer.size()));
    if (length == 0 || length == buffer.size()) throw std::runtime_error("Cannot locate executable.");
    buffer.resize(length);
    return fs::canonical(buffer);
#elif defined(__APPLE__)
    std::uint32_t length = 0;
    _NSGetExecutablePath(nullptr, &length);
    std::string buffer(length, '\0');
    if (_NSGetExecutablePath(buffer.data(), &length) != 0) throw std::runtime_error("Cannot locate executable.");
    return fs::canonical(buffer.c_str());
#else
    return fs::canonical("/proc/self/exe");
#endif
}
}  // namespace

int launchDashboard() {
    try {
        const auto binary = executablePath();
        const auto server = binary.parent_path() / "dashboard" / "src" / "main.ts";
        if (!fs::is_regular_file(server) ||
            !fs::is_regular_file(server.parent_path() / "web" / "index.html")) {
            std::cerr << "Dashboard files missing. Build the repoready_dashboard target or extract the full archive.\n";
            return kExitUsageError;
        }
#ifdef _WIN32
        // Search only PATH. The CRT's default search also checks the working directory.
        wchar_t* path = nullptr;
        std::size_t size = 0;
        if (_wdupenv_s(&path, &size, L"PATH") != 0 || !path) throw std::runtime_error("Missing PATH.");
        std::wstring node(32768, L'\0');
        const auto length = SearchPathW(path, L"node.exe", nullptr, static_cast<DWORD>(node.size()), node.data(), nullptr);
        std::free(path);
        if (length && length < node.size()) {
            node.resize(length);
            const auto arg1 = L"\"" + server.wstring() + L"\"";
            const auto arg2 = L"\"" + binary.wstring() + L"\"";
            const wchar_t* argv[] = {L"node", arg1.c_str(), arg2.c_str(), nullptr};
            const auto code = _wspawnv(_P_WAIT, node.c_str(), argv);
            if (code != -1) return static_cast<int>(code);
        }
#else
        execlp("node", "node", server.c_str(), binary.c_str(), static_cast<char*>(nullptr));
#endif
        std::cerr << "Could not start Node.js. Install Node.js 24.12 or newer and check PATH.\n";
    } catch (const std::exception& error) {
        std::cerr << "Dashboard startup failed: " << error.what() << '\n';
    }
    return kExitUsageError;
}
}  // namespace repoready::cli
