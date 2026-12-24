#include <iostream>
#include <string>

#include "repoready/report.hpp"

int main() {
    repoready::ScanResult result;
    result.fileCount = 2;
    result.hasReadme = true;
    result.languages["C++"] = 2;
    result.buildSystems = {"CMake", "a\"b\\c\n"};

    const std::string expected =
        R"({"schemaVersion":1,"engineVersion":"0.1.0","files":2,"directories":0,)"
        R"("skippedLinks":0,"unreadableEntries":0,"truncated":false,)"
        R"("hasReadme":true,"hasLicense":false,"languages":{"C++":2},)"
        R"("buildSystems":["CMake","a\"b\\c\u000a"]})";

    const std::string actual = repoready::toJson(result);
    if (actual != expected) {
        std::cerr << "Unexpected JSON: " << actual << '\n';
        return 1;
    }
    return 0;
}
