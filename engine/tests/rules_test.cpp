#include <iostream>

#include "repoready/rules.hpp"

int main() {
    repoready::ScanResult result;
    result.hasContributing = true;
    result.hasSecurityPolicy = true;
    result.hasCodeOfConduct = true;
    const bool bothMissing = repoready::evaluate(result).size() == 2;

    result.hasReadme = true;
    const auto one = repoready::evaluate(result);
    const bool licenseOnly = one.size() == 1 && one.front().id == "DOC002";

    result.hasLicense = true;
    const bool clean = repoready::evaluate(result).empty();

    result.envFiles = {".env", "api/.env"};
    const auto env = repoready::evaluate(result);
    const bool envFound = env.size() == 2 && env.back().path == "api/.env";

    result.envFiles.clear();
    result.analyzedReadme = "README.rst";
    result.hasUsageSection = true;
    const auto section = repoready::evaluate(result);
    const bool sectionFound = section.size() == 1 && section.front().id == "DOC005"
        && section.front().path == "README.rst";

    result.hasInstallSection = true;
    result.brokenLinks = {"a.md", "b.md"};
    const auto links = repoready::evaluate(result);
    const bool linksFound = links.size() == 2 && links.back().id == "DOC008" && links.back().path == "b.md";

    if (!linksFound || !sectionFound || !bothMissing || !licenseOnly || !clean || !envFound) {
        std::cerr << "Unexpected findings\n";
        return 1;
    }
    return 0;
}
