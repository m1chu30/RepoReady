add_library(repoready_cli_lib STATIC src/cli.cpp src/dashboard.cpp)
target_include_directories(repoready_cli_lib PUBLIC src)
target_link_libraries(repoready_cli_lib
    PUBLIC repoready_engine
    PRIVATE repoready_options)

add_executable(repoready_cli src/main.cpp)
set_target_properties(repoready_cli PROPERTIES OUTPUT_NAME repoready)
target_link_libraries(repoready_cli PRIVATE repoready_cli_lib repoready_options)

add_custom_target(repoready_dashboard
    COMMAND node scripts/build-dashboard.mjs "$<TARGET_FILE_DIR:repoready_cli>"
    WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}"
    DEPENDS repoready_cli
    VERBATIM)

if(BUILD_TESTING)
    add_executable(repoready_cli_tests tests/cli_test.cpp)
    target_link_libraries(repoready_cli_tests PRIVATE repoready_cli_lib repoready_options)
    add_test(NAME cli.commands COMMAND repoready_cli_tests)
    add_test(NAME cli.paths COMMAND "${CMAKE_COMMAND}"
        "-DCLI=$<TARGET_FILE:repoready_cli>" -P "${CMAKE_CURRENT_SOURCE_DIR}/tests/paths.cmake")
endif()
