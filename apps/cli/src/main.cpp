#include <iostream>
#include <string>
#include <string_view>
#include <vector>

#include "cli.hpp"

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <io.h>

#include <exception>
#include <filesystem>

// Windows passes arguments as UTF-16. The CLI works with UTF-8 on every platform.
int wmain(int argc, wchar_t* argv[]) {
    std::vector<std::string> storage;
    try {
        for (int i = 1; i < argc; ++i) {
            const std::u8string utf8 = std::filesystem::path(argv[i]).u8string();
            storage.emplace_back(utf8.begin(), utf8.end());
        }
    } catch (const std::exception&) {
        std::cerr << "Error: an argument is not valid Unicode.\n";
        return repoready::cli::kExitUsageError;
    }
    const std::vector<std::string_view> args(storage.begin(), storage.end());

    const UINT codePage = GetConsoleOutputCP();
    SetConsoleOutputCP(CP_UTF8);
    const auto handle = GetStdHandle(STD_OUTPUT_HANDLE);
    DWORD mode = 0;
    const bool interactive = _isatty(2) && GetConsoleMode(handle, &mode)
        && SetConsoleMode(handle, mode | ENABLE_VIRTUAL_TERMINAL_PROCESSING);
    const int exitCode = repoready::cli::run(args, std::cout, std::cerr, interactive);
    std::cout.flush();
    if (interactive) SetConsoleMode(handle, mode);
    if (codePage) SetConsoleOutputCP(codePage);
    return exitCode;
}
#else
#include <unistd.h>
int main(int argc, char* argv[]) {
    std::vector<std::string_view> args;
    for (int i = 1; i < argc; ++i) {
        args.emplace_back(argv[i]);
    }
    return repoready::cli::run(args, std::cout, std::cerr, isatty(1) && isatty(2));
}
#endif
