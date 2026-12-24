add_library(repoready_engine STATIC src/version.cpp src/scanner.cpp)

target_include_directories(repoready_engine PUBLIC include)
target_compile_definitions(repoready_engine PRIVATE REPOREADY_VERSION="${PROJECT_VERSION}")
target_link_libraries(repoready_engine PRIVATE repoready_options)

if(BUILD_TESTING)
    add_executable(repoready_engine_tests tests/version_test.cpp)
    target_link_libraries(repoready_engine_tests PRIVATE repoready_engine repoready_options)
    add_test(NAME engine.version COMMAND repoready_engine_tests)

    add_executable(repoready_scanner_tests tests/scanner_test.cpp)
    target_link_libraries(repoready_scanner_tests PRIVATE repoready_engine repoready_options)
    add_test(NAME engine.scanner COMMAND repoready_scanner_tests)
endif()
