add_library(repoready_engine STATIC src/init.cpp src/version.cpp src/scanner.cpp src/report.cpp src/rules.cpp src/readme.cpp src/npm.cpp src/ci.cpp src/export.cpp src/config.cpp src/gitindex.cpp)

target_include_directories(repoready_engine PUBLIC include)
target_compile_definitions(repoready_engine PRIVATE REPOREADY_VERSION="${PROJECT_VERSION}")
target_link_libraries(repoready_engine PRIVATE repoready_options)

if(BUILD_TESTING)
    foreach(name version scanner report rules score npm)
        add_executable(repoready_${name}_tests tests/${name}_test.cpp)
        target_link_libraries(repoready_${name}_tests PRIVATE repoready_engine repoready_options)
        add_test(NAME engine.${name} COMMAND repoready_${name}_tests)
    endforeach()

    add_executable(repoready_export_tests tests/export_test.cpp)
    target_link_libraries(repoready_export_tests PRIVATE repoready_engine repoready_options)
    add_test(NAME engine.export COMMAND repoready_export_tests)
endif()
