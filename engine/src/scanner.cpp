#include "repoready/scanner.hpp"

#include <stdexcept>
#include <system_error>
#include <vector>

#include "ci.hpp"
#include "config.hpp"
#include "gitindex.hpp"
#include "npm.hpp"
#include "readme.hpp"

namespace repoready {
namespace {

namespace fs = std::filesystem;

std::string toUtf8(const fs::path& path) {
    const std::u8string utf8 = path.generic_u8string();
    return std::string(utf8.begin(), utf8.end());
}

std::string lowerName(const fs::path& path) {
    std::string text = toUtf8(path);
    for (char& c : text) {
        if (c >= 'A' && c <= 'Z') {
            c = static_cast<char>(c - 'A' + 'a');
        }
    }
    return text;
}

bool isExcluded(const std::string& name) {
    static const std::set<std::string> excluded{".git", "node_modules", ".vs"};
    return excluded.contains(name);
}

// Build output is not analyzed, but it is still searched for environment files.
bool isOutputDirectory(const std::string& name) {
    return name == "build" || name == "out" || name == "dist";
}

bool isDocument(const std::string& extension) {
    static const std::set<std::string> extensions{"", ".md", ".markdown", ".rst", ".txt", ".adoc"};
    return extensions.contains(extension);
}

bool isEnvFile(const std::string& name) {
    if (name != ".env" && !name.starts_with(".env.")) {
        return false;
    }
    return !name.ends_with(".example") && !name.ends_with(".sample") && !name.ends_with(".template");
}

void classifyFile(const fs::path& file, const fs::path& relative, ScanResult& result) {
    static const std::map<std::string, std::string> languages{
        {".c", "C"},           {".h", "C/C++ header"}, {".cpp", "C++"},       {".cc", "C++"},
        {".cxx", "C++"},       {".hpp", "C++"},        {".cs", "C#"},         {".js", "JavaScript"},
        {".jsx", "JavaScript"}, {".ts", "TypeScript"}, {".tsx", "TypeScript"}, {".py", "Python"},
        {".java", "Java"},     {".go", "Go"},          {".rs", "Rust"},       {".html", "HTML"},
        {".css", "CSS"}};
    static const std::map<std::string, std::string> buildFiles{
        {"cmakelists.txt", "CMake"}, {"package.json", "npm"},        {"cargo.toml", "Cargo"},
        {"go.mod", "Go modules"},    {"pom.xml", "Maven"},           {"build.gradle", "Gradle"},
        {"build.gradle.kts", "Gradle"}, {"pyproject.toml", "Python project"}, {"makefile", "Make"}};

    const std::string name = lowerName(file.filename());
    const std::string extension = lowerName(file.extension());
    analyzeCiFile(file, toUtf8(relative), result);
    // Only text documents count, so that readme.png is not treated as a README.
    const std::string stem = isDocument(extension) ? lowerName(file.stem()) : std::string{};
    const std::string folder = lowerName(relative.parent_path());

    if (const auto it = languages.find(extension); it != languages.end()) {
        ++result.languages[it->second];
    }
    if (const auto it = buildFiles.find(name); it != buildFiles.end()) {
        result.buildSystems.insert(it->second);
    }
    if (extension == ".sln" || extension == ".slnx" || extension == ".vcxproj") {
        result.buildSystems.insert("MSBuild");
    }
    if (isEnvFile(name)) {
        result.envFiles.insert(toUtf8(relative));
    }
    if (folder.empty()) {
        result.hasGitignore = result.hasGitignore || name == ".gitignore";
        result.hasReadme = result.hasReadme || stem == "readme";
        // Plain text has no reliable heading syntax, so only markup formats are analyzed.
        if (stem == "readme" && (extension == ".md" || extension == ".markdown" || extension == ".rst"
                                 || extension == ".adoc")) {
            analyzeReadme(file, toUtf8(relative), result);
        }
        result.hasLicense = result.hasLicense || stem == "license";
    }
    if (folder.empty() || folder == ".github" || folder == "docs") {
        result.hasContributing = result.hasContributing || stem == "contributing";
        result.hasSecurityPolicy = result.hasSecurityPolicy || stem == "security";
        result.hasCodeOfConduct = result.hasCodeOfConduct || stem == "code_of_conduct";
    }
}

}  // namespace

ScanResult scanRepository(const fs::path& root, const ScanOptions& options) {
    std::error_code error;
    if (!fs::is_directory(fs::symlink_status(root, error))) {
        throw std::invalid_argument("path is not an accessible directory");
    }

    ScanResult result;
    if (options.useConfig) {
        result.disabledRules = loadDisabledRules(root);
    }
    std::vector<fs::path> pending{root};
    std::vector<fs::path> outputs;  // searched last, so they cannot use up the limit first
    std::size_t visited = 0;
    std::size_t manifests = 0;
    fs::path manifest;
    bool atRoot = true;

    while (!pending.empty() || !outputs.empty()) {
        const bool envOnly = pending.empty();
        std::vector<fs::path>& queue = envOnly ? outputs : pending;
        const fs::path directory = queue.back();
        queue.pop_back();

        fs::directory_iterator it(directory, error);
        if (error) {
            if (atRoot) {
                throw std::invalid_argument("directory cannot be read");
            }
            ++result.unreadableEntries;
            continue;
        }

        while (it != fs::directory_iterator{}) {
            if (visited >= options.maxEntries) {
                result.truncated = true;
                break;
            }
            ++visited;
            if (options.onProgress && visited % 512 == 0) options.onProgress(visited);

            const fs::file_type type = it->symlink_status(error).type();
            if (error) {
                ++result.unreadableEntries;
            } else if (type == fs::file_type::directory) {
                const std::string name = lowerName(it->path().filename());
                if (!isExcluded(name)) {
                    if (envOnly || isOutputDirectory(name)) {
                        outputs.push_back(it->path());
                    } else {
                        ++result.directoryCount;
                        pending.push_back(it->path());
                    }
                }
            } else if (type == fs::file_type::regular && envOnly) {
                if (isEnvFile(lowerName(it->path().filename()))) {
                    result.envFiles.insert(toUtf8(it->path().lexically_relative(root)));
                }
            } else if (type == fs::file_type::regular) {
                ++result.fileCount;
                if (it->path().filename() == "package.json") {
                    ++manifests;
                    if (atRoot) manifest = it->path();
                }
                classifyFile(it->path(), it->path().lexically_relative(root), result);
            } else {
                ++result.skippedLinks;
            }

            it.increment(error);
            if (error) {
                ++result.unreadableEntries;
                break;
            }
        }
        if (result.truncated) break;
        atRoot = false;
    }

    if (options.onProgress) options.onProgress(visited);
    if (manifests == 1 && !manifest.empty() && !result.truncated && !result.unreadableEntries &&
        !result.disabledRules.contains("DOC010") && !result.analyzedReadme.empty()) {
        checkNpmScripts(root, manifest, result);
    }
    if (!result.envFiles.empty()) {
        if (const auto tracked = findTracked(root, result.envFiles)) {
            for (const std::string& path : result.envFiles) {
                (tracked->contains(path) ? result.trackedEnvFiles : result.untrackedEnvFiles).insert(path);
            }
            result.envFiles.clear();
        }
    }
    return result;
}

}  // namespace repoready
