#include <chrono>
#include <fstream>
#include <iostream>
#include <stdexcept>
#include <string>

#include "repoready/scanner.hpp"
#include "repoready/rules.hpp"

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
    check(!result.hasContributing && result.envFiles.empty(), "nothing extra");
    check(repoready::scanRepository(root, {.maxEntries = 1}).truncated, "entry limit");

    fs::create_directories(root / ".github");
    std::ofstream(root / ".github" / "CONTRIBUTING.md") << "";
    std::ofstream(root / "src" / "SECURITY.md") << "";
    std::ofstream(root / "src" / ".env") << "";
    std::ofstream(root / ".env.example") << "";

    const repoready::ScanResult extended = repoready::scanRepository(root);
    check(extended.hasContributing, "contributing in .github");
    check(!extended.hasSecurityPolicy, "nested security file ignored");
    check(extended.envFiles == std::set<std::string>{"src/.env"}, "env files");

    fs::create_directories(root / "build" / "debug");
    std::ofstream(root / "build" / "debug" / ".env") << "";
    std::ofstream(root / "build" / "generated.cpp") << "";
    const repoready::ScanResult output = repoready::scanRepository(root);
    check(output.envFiles.contains("build/debug/.env"), "env file in build output");
    check(output.languages.at("C++") == 1, "build output not counted");

    check(extended.analyzedReadme == "README.md" && !extended.hasInstallSection, "no sections");

    std::ofstream(root / "README.md") << "# Test\n```\n# Installation\n```\n";
    check(!repoready::scanRepository(root).hasInstallSection, "heading inside code ignored");

    std::ofstream(root / "README.md") << "\xEF\xBB\xBF## Installation\r\n\r\nUsage\r\n-----\r\n";
    const repoready::ScanResult sections = repoready::scanRepository(root);
    check(sections.hasInstallSection && sections.hasUsageSection, "sections found");

    std::ofstream(root / "README.md")
        << "[ok](src/main.cpp) [root](/package.json) [web](https://example.com) [top](#top) [up](../x)\n"
        << "[gone](docs/missing.md#part \"Title\") ![img](<no image.png>) `[code](code.md)`\n"
        << "```\n[fenced](fenced.md)\n```\n"
        << "[ref]: gone%20file.md\n";
    std::ofstream(root / ".github" / "CODE_OF_CONDUCT.md") << "";
    const repoready::ScanResult links = repoready::scanRepository(root);
    check(links.brokenLinks == std::set<std::string>{"docs/missing.md", "gone file.md", "no image.png"},
          "broken links");
    check(links.hasCodeOfConduct, "code of conduct");

    check(!links.hasCi, "no CI yet");
    fs::create_directories(root / ".github" / "workflows");
    std::ofstream(root / ".github" / "workflows" / "ci.yml") << "steps:\n  - run: npm ci\n  # run: npm test\n";
    const repoready::ScanResult untested = repoready::scanRepository(root);
    check(untested.hasCi && !untested.hasCiTests, "CI without tests");
    std::ofstream(root / ".github" / "workflows" / "test.yaml") << "  - run: ctest --test-dir build\n";
    check(repoready::scanRepository(root).hasCiTests, "CI with tests");

    std::ofstream(root / "README.md") << "  \t\n";
    std::ofstream(root / "CMakeLists.txt") << "";
    fs::remove(root / ".github" / "workflows" / "test.yaml");
    const auto workflow = root / ".github" / "workflows" / "ci.yml";
    std::ofstream(workflow) << "  - name: npm test\n    run: cmake -S . -B build\n";
    const auto ids = [&]() {
        const auto sample = repoready::scanRepository(root);
        std::set<std::string> found;
        for (const auto& issue : repoready::evaluate(sample)) found.emplace(issue.id);
        return found;
    };
    const auto before = ids();
    check(before.contains("DOC009") && !before.contains("DOC005") && !before.contains("DOC006"), "empty README");
    check(before.contains("CI002") && before.contains("CI003") && before.contains("CFG001"), "missing checks");
    std::ofstream(root / ".gitignore") << ".env\n";
    std::ofstream(workflow) << "  - run: |\n      cmake --build build\n      node --test\n";
    const auto after = ids();
    check(!after.contains("CI002") && !after.contains("CI003") && !after.contains("CFG001"), "multiline checks");

    fs::remove(root / "README.md");
    std::ofstream(root / "readme.png") << "";
    check(!repoready::scanRepository(root).hasReadme, "image is not a README");

    std::ofstream(root / ".repoready") << "# comment\ndisable = DOC002, DOC003\n";
    check(repoready::scanRepository(root).disabledRules == std::set<std::string>{"DOC002", "DOC003"}, "config");
    check(repoready::scanRepository(root, {.useConfig = false}).disabledRules.empty(), "config ignored");
    std::ofstream(root / ".repoready") << "disable = NOPE\n";
    bool rejected = false;
    try {
        repoready::scanRepository(root);
    } catch (const std::invalid_argument&) {
        rejected = true;
    }
    check(rejected, "unknown rule rejected");
    fs::remove(root / ".repoready");

    // A minimal version 2 Git index that tracks build/debug/.env.
    const std::string tracked = "build/debug/.env";
    std::string index("DIRC\0\0\0\2\0\0\0\1", 12);
    std::string entry(62, '\0');
    entry += tracked;
    entry.resize((entry.size() + 8) / 8 * 8, '\0');
    index += entry + std::string(20, '\0');
    fs::create_directories(root / ".git");
    std::ofstream(root / ".git" / "index", std::ios::binary) << index;
    std::ofstream(root / ".env") << "";
    const repoready::ScanResult git = repoready::scanRepository(root);
    check(git.trackedEnvFiles == std::set<std::string>{tracked}, "tracked env file");
    check(git.untrackedEnvFiles == std::set<std::string>{".env", "src/.env"} && git.envFiles.empty(), "untracked env file");
    std::ofstream(root / ".git" / "index", std::ios::binary) << "broken";
    check(repoready::scanRepository(root).envFiles.size() == 3, "unreadable index");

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
