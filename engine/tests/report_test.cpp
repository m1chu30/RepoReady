#include <iostream>
#include <string>

#include "repoready/report.hpp"

int main() {
    repoready::ScanResult result;
    result.fileCount = 2;
    result.hasReadme = true;
    result.hasContributing = true;
    result.hasSecurityPolicy = true;
    result.hasCodeOfConduct = true;
    result.hasCi = true;
    result.hasCiTests = true;
    result.hasGitignore = true;
    result.hasCiBuild = true;
    result.languages["C++"] = 2;
    result.buildSystems = {"CMake", "a\"b\\c\n"};

    const std::string expected =
        R"({"schemaVersion":1,"engineVersion":"0.2.0","files":2,"directories":0,)"
        R"("skippedLinks":0,"unreadableEntries":0,"truncated":false,)"
        R"("hasReadme":true,"hasLicense":false,"score":90,"languages":{"C++":2},)"
        R"("buildSystems":["CMake","a\"b\\c\u000a"],)"
        R"("findings":[{"ruleId":"DOC002","severity":"warning",)"
        R"("description":"LICENSE is missing","path":"LICENSE",)"
        R"("resolution":"Choose a license and add it to the repository root.",)"
        R"("explanation":"Without a license, others have no clear permission to reuse the code."}],"disabledRules":[]})";

    const std::string actual = repoready::toJson(result);
    if (actual != expected) {
        std::cerr << "Unexpected JSON: " << actual << '\n';
        return 1;
    }
    return 0;
}
