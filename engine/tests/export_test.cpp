#include <iostream>
#include <string>

#include "repoready/export.hpp"

int main() {
    repoready::ScanResult result;
    result.envFiles.insert("<img src=x>/.env");

    const std::string html = repoready::toHtml(result);
    const std::string markdown = repoready::toMarkdown(result);
    const bool htmlSafe = html.find("<img") == std::string::npos
        && html.find("&lt;img src=x&gt;/.env") != std::string::npos;
    const bool markdownSafe = markdown.find("\\<img src\\=x\\>\\/\\.env") != std::string::npos;

    if (!htmlSafe || !markdownSafe || !markdown.starts_with("# RepoReady report")) {
        std::cerr << "Unexpected export\n" << markdown << html;
        return 1;
    }
    return 0;
}
