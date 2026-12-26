#include <chrono>
#include <filesystem>
#include <fstream>
#include <iostream>

#include "repoready/export.hpp"
#include "repoready/report.hpp"
#include "repoready/rules.hpp"

int main() {
    namespace fs = std::filesystem;
    const auto id = std::chrono::steady_clock::now().time_since_epoch().count();
    const auto root = fs::temp_directory_path() / ("repoready_npm_" + std::to_string(id));
    fs::create_directory(root);
    const auto manifest = root / "package.json";
    const auto readme = root / "README.md";
    int failures = 0;
    const auto check = [&](bool ok, const char* name) {
        if (!ok) {
            std::cerr << "Failed: " << name << '\n';
            ++failures;
        }
    };
    const auto clean = [&] { return repoready::scanRepository(root).missingScripts.empty(); };
    std::ofstream(readme) << "## Setup\n```bash\n$ npm run dev\n```\n";
    check(clean(), "missing manifest");
    for (const auto* data : {"{", "[]", "{\"scripts\":[]}", "{\"scripts\":{\"dev\":1}}",
                             "{\"scripts\":{},}", "{\"scripts\":{}}garbage", "{\"scripts\":{},\"scripts\":{}}",
                             "{\"scripts\":{},\"other\":[1,]}", "{\"workspaces\":[\"apps/*\"]}"}) {
        std::ofstream(manifest) << data;
        check(clean(), "malformed or ambiguous manifest");
    }
    std::ofstream(manifest) << R"({"scripts":{"d\u0065v":"node dev.js","build:lib":"node build.js"}})";
    check(clean(), "escaped existing script");
    std::ofstream(readme) << "# Demo\n\n## Setup\n### Local\n```sh\n$ npm run dev\nnpm run compile:css\n```\n"
                          << "Usage\n-----\nRun `npm run docs` then `npm run build:lib`.\n"
                          << "npm run docs\n## Changelog\n`npm run obsolete`\n";
    const auto result = repoready::scanRepository(root);
    int count = 0;
    for (const auto& issue : repoready::evaluate(result)) {
        if (issue.id != "DOC010") continue;
        ++count;
        check(issue.path == "README.md" && issue.severity == "warning" && !issue.resolution.empty(), "finding");
        check(issue.description == "Missing npm scripts in package.json: compile:css (README line 7), docs (README line 11)",
              "locations, section boundaries and deduplication");
    }
    check(count == 1, "one finding per README");
    check(repoready::toJson(result).find("\"ruleId\":\"DOC010\"") != std::string::npos, "JSON report");
    check(repoready::toHtml(result).find("compile:css") != std::string::npos, "HTML report");
    check(repoready::toMarkdown(result).find("README line 11") != std::string::npos, "Markdown report");

    std::ofstream(root / ".repoready") << "disable = DOC010\n";
    check(clean() && !repoready::scanRepository(root, {.useConfig = false}).missingScripts.empty(), "config");
    fs::remove(root / ".repoready");
    fs::create_directory(root / "sub");
    std::ofstream(root / "sub" / "package.json") << "{}";
    check(clean(), "multiple package roots");
    fs::remove(root / "sub" / "package.json");
    std::ofstream(readme) << "## Usage\n```bash\ncd sub\nnpm run dev2\n```\n";
    check(clean(), "working directory change");
    std::ofstream(readme) << "## Usage\n```json\nnpm run fake\n```\n<!--\nnpm run ignored\n-->\n"
                          << "npm run start\nnpm run env\nnpm run test -w app\nnpm run other --prefix app\n"
                          << "npm run optional --if-present\nnpm run $NAME\n`npm run <script>`\n";
    check(!clean(), "missing start script without server.js");
    std::ofstream(root / "server.js") << "";
    check(clean(), "non-shell examples, implicit scripts, options and placeholders");
    std::ofstream(readme) << "## Quick start\n~~~console\nnpm run test -- --watch\n~~~\n";
    std::ofstream(manifest) << R"({"a":[true,null,false,-1.2e3],"other":{"scripts":{"test":"ignored"}}})";
    check(!clean(), "nested scripts do not count");
    std::ofstream(manifest) << R"({"scripts":{"test":"node -e \"require('fs').writeFileSync('ran','')\""}})";
    check(clean() && !fs::exists(root / "ran"), "read only");
    std::ofstream(manifest) << std::string(256 * 1024, ' ') << "{}";
    check(clean(), "oversized manifest");
#ifndef _WIN32
    fs::remove(manifest);
    std::ofstream(root / "other.json") << "{}";
    fs::create_symlink(root / "other.json", manifest);
    check(clean(), "symlinked manifest");
#endif
    fs::remove_all(root);
    return failures ? 1 : 0;
}
