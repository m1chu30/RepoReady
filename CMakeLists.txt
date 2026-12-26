cmake_minimum_required(VERSION 3.25)

project(RepoReady VERSION 0.2.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(repoready_options INTERFACE)
if(MSVC)
    target_compile_options(repoready_options INTERFACE /W4 /permissive- /utf-8)
else()
    target_compile_options(repoready_options INTERFACE -Wall -Wextra -Wpedantic)
endif()

include(CTest)

add_subdirectory(engine)
add_subdirectory(apps/cli)
