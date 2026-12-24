#include <iostream>

#include "repoready/version.hpp"

int main() {
    if (repoready::version() != "0.1.0") {
        std::cerr << "Unexpected version: " << repoready::version() << '\n';
        return 1;
    }
    return 0;
}