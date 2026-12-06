cmake_minimum_required(VERSION 3.5.0)
project(harmogram LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_library(harmogram SHARED harmogram.cpp)
target_compile_options(harmogram PRIVATE -Wall -Wextra -Wpedantic)
target_link_libraries(harmogram PUBLIC libace_napi.z.so dl)

add_library(attachmentmeta SHARED attachment_meta.cpp)
target_compile_options(attachmentmeta PRIVATE -Wall -Wextra -Wpedantic)
target_link_libraries(attachmentmeta PUBLIC libace_napi.z.so libnative_media_avsource.so libnative_media_core.so libnative_media_codecbase.so)

# TDLib is deliberately loaded at runtime. A demo build needs neither its
# headers nor a fabricated placeholder .so. Package genuine HarmonyOS arm64
# binaries under entry/libs/arm64-v8a when enabling the live transport.
