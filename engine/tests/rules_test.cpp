#include <iostream>

#include "repoready/rules.hpp"

int main() {
    repoready::ScanResult result;
    result.hasContributing = true;
    result.hasSecurityPolicy = true;
    const bool bothMissing = repoready::evaluate(result).size() == 2;

    result.hasReadme = true;
    const auto one = repoready::evaluate(result);
    const bool licenseOnly = one.size() == 1 && one.front().id == "DOC002";

    result.hasLicense = true;
    const bool clean = repoready::evaluate(result).empty();

    result.envFiles = {".env", "api/.env"};
    const auto env = repoready::evaluate(result);
    const bool envFound = env.size() == 2 && env.back().path == "api/.env";

    if (!bothMissing || !licenseOnly || !clean || !envFound) {
        std::cerr << "Unexpected findings\n";
        return 1;
    }
    return 0;
}
