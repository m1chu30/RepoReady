#include <iostream>

#include "repoready/rules.hpp"

int main() {
    repoready::ScanResult result;
    const bool bothMissing = repoready::evaluate(result).size() == 2;

    result.hasReadme = true;
    const auto one = repoready::evaluate(result);
    const bool licenseOnly = one.size() == 1 && one.front().id == "DOC002";

    result.hasLicense = true;
    const bool clean = repoready::evaluate(result).empty();

    if (!bothMissing || !licenseOnly || !clean) {
        std::cerr << "Unexpected findings\n";
        return 1;
    }
    return 0;
}
