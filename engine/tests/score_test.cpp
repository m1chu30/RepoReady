#include <iostream>

#include "repoready/rules.hpp"

int main() {
    repoready::ScanResult empty;
    const int actual = repoready::score(repoready::evaluate(empty));
    if (repoready::score({}) != 100 || actual != 70) {
        std::cerr << "Unexpected score: " << actual << '\n';
        return 1;
    }
    return 0;
}
