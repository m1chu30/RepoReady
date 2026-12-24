#include <chrono>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>

#include "repoready/scanner.hpp"

int main() {
    namespace fs = std::filesystem;

    const auto stamp = std::chrono::steady_clock::now().time_since_epoch().count();
    const fs::path root = fs::temp_directory_path() / ("repoready_test_" + std::to_string(stamp));
    fs::create_directories(root / "src");
    fs::create_directories(root / "node_modules");
    std::ofstream(root / "README.md") << "# Test";
    std::ofstream(root / "package.json") << "{}";
    std::ofstream(root / "src" / "main.cpp") << "int main() {}";
    std::ofstream(root / "node_modules" / "ignored.js") << "";

    int failures = 0;
    const auto check = [&failures](bool condition, const char* name) {
        if (!condition) {
            std::cerr << "Failed: " << name << '\n';
            ++failures;
        }
    };

    const repoready::ScanResult result = repoready::scanRepository(root);
    check(result.fileCount == 3, "file count");
    check(result.directoryCount == 1, "directory count");
    check(result.languages.contains("C++"), "C++ detected");
    check(!result.languages.contains("JavaScript"), "node_modules excluded");
    check(result.buildSystems.contains("npm"), "npm detected");
    check(result.hasReadme && !result.hasLicense, "documentation files");
    check(repoready::scanRepository(root, {.maxEntries = 1}).truncated, "entry limit");

    bool threw = false;
    try {
        repoready::scanRepository(root / "missing");
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    check(threw, "invalid path");

    fs::remove_all(root);
    return failures == 0 ? 0 : 1;
}
