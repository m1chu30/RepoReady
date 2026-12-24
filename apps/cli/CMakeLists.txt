add_library(repoready_cli_lib STATIC src/cli.cpp)
target_include_directories(repoready_cli_lib PUBLIC src)
target_link_libraries(repoready_cli_lib
    PUBLIC repoready_engine
    PRIVATE repoready_options)

add_executable(repoready_cli src/main.cpp)
set_target_properties(repoready_cli PROPERTIES OUTPUT_NAME repoready)
target_link_libraries(repoready_cli PRIVATE repoready_cli_lib repoready_options)

if(BUILD_TESTING)
    add_executable(repoready_cli_tests tests/cli_test.cpp)
    target_link_libraries(repoready_cli_tests PRIVATE repoready_cli_lib repoready_options)
    add_test(NAME cli.commands COMMAND repoready_cli_tests)
endif()