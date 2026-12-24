#include "cli.hpp"

#include <ostream>

#include "repoready/version.hpp"

namespace repoready::cli {
    namespace {

        constexpr std::string_view kUsage =
            "Usage: repoready <command>\n"
            "\n"
            "Commands:\n"
            "  version    Show the RepoReady version\n"
            "  help       Show this help\n";

    }  // namespace

    int run(const std::vector<std::string_view>& args, std::ostream& out, std::ostream& err) {
        if (args.empty()) {
            out << kUsage;
            return kExitSuccess;
        }

        const std::string_view command = args.front();
        const bool isHelp = command == "help" || command == "--help";
        const bool isVersion = command == "version" || command == "--version";

        if (!isHelp && !isVersion) {
            err << "Error: unknown command '" << command << "'.\n\n" << kUsage;
            return kExitUsageError;
        }

        if (args.size() > 1) {
            err << "Error: '" << command << "' does not accept arguments.\n";
            return kExitUsageError;
        }

        if (isHelp) {
            out << kUsage;
        }
        else {
            out << "RepoReady " << repoready::version() << '\n';
        }
        return kExitSuccess;
    }

}  // namespace repoready::cli