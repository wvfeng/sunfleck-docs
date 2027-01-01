cmake_minimum_required(VERSION 3.25)
project(SunfleckDocumentation VERSION 1.3.5 LANGUAGES C CXX)

if(NOT EMSCRIPTEN)
  message(FATAL_ERROR "Configure with the Emscripten toolchain.")
endif()
find_package(Sunfleck ${PROJECT_VERSION} EXACT CONFIG REQUIRED)
find_package(Python3 3.9 REQUIRED COMPONENTS Interpreter)
if(NOT Sunfleck_WEB_ASSETS)
  message(FATAL_ERROR "Set Sunfleck_DIR to the installed Wasm SDK CMake package.")
endif()
set(SUNFLECK_FLECKC "" CACHE FILEPATH "fleckc from the matching host SDK")
set(SUNFLECK_FLECKC_SOURCE_DIR "" CACHE PATH "Matching Core source for building fleckc for Node.js")
if(SUNFLECK_FLECKC_SOURCE_DIR)
  find_program(SUNFLECK_NODE_EXECUTABLE node REQUIRED)
  add_executable(fleckc_node "${SUNFLECK_FLECKC_SOURCE_DIR}/tools/fleckc.cpp")
  target_include_directories(fleckc_node PRIVATE "${SUNFLECK_FLECKC_SOURCE_DIR}/src")
  target_link_libraries(fleckc_node PRIVATE Sunfleck::sunfleck)
  set_target_properties(fleckc_node PROPERTIES SUFFIX ".js")
  set(fleckc_node_fs "${CMAKE_CURRENT_SOURCE_DIR}/tools/fleckc-node-fs.js")
  target_link_options(fleckc_node PRIVATE -sENVIRONMENT=node -lnodefs.js -sFORCE_FILESYSTEM
    -sSINGLE_FILE=1 -sWASM_ASYNC_COMPILATION=0 -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=524288
    "--pre-js=${fleckc_node_fs}")
  set_property(TARGET fleckc_node APPEND PROPERTY LINK_DEPENDS "${fleckc_node_fs}")
  set(fleckc "$<TARGET_FILE:fleckc_node>")
  set(fleckc_runner "${SUNFLECK_NODE_EXECUTABLE}")
  set(fleckc_dependencies fleckc_node)
  set(type_catalog "${SUNFLECK_FLECKC_SOURCE_DIR}/bindings/types/csharp.json")
elseif(NOT EXISTS "${SUNFLECK_FLECKC}")
  message(FATAL_ERROR "Set SUNFLECK_FLECKC to the host SDK's fleckc executable.")
else()
  set(fleckc "${SUNFLECK_FLECKC}")
  set(fleckc_dependencies "${fleckc}")
  get_filename_component(fleckc_bin "${fleckc}" DIRECTORY)
  set(type_catalog "${fleckc_bin}/../share/sunfleck/types/csharp.json")
endif()
# Keep page generation and native previews in sync with the installed headers.
if(NOT EXISTS "${Sunfleck_WEB_ASSETS}/../../../include/sunfleck/numeric_box.hpp")
  list(APPEND type_arguments --legacy-inputs)
else()
  set(docs_input_controls ON)
endif()
if(EXISTS "${type_catalog}")
  list(APPEND fleckc_dependencies "${type_catalog}")
  list(APPEND type_arguments --types "${type_catalog}")
endif()
set(SUNFLECK_DOC_FONT "${CMAKE_CURRENT_SOURCE_DIR}/assets/fonts/NotoSansCJKsc-Regular.otf" CACHE FILEPATH "Licensed CJK documentation font")
set(SUNFLECK_DOC_MONO "${CMAKE_CURRENT_SOURCE_DIR}/assets/fonts/NotoSansMono.ttf" CACHE FILEPATH "Licensed monospaced documentation font")
foreach(font IN ITEMS SUNFLECK_DOC_FONT SUNFLECK_DOC_MONO)
  if(NOT EXISTS "${${font}}")
    message(FATAL_ERROR "Missing font ${${font}}. See assets/fonts/README.md or set ${font}.")
  endif()
endforeach()

file(GLOB_RECURSE pages CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/content/*.fleck"
  "${CMAKE_CURRENT_SOURCE_DIR}/components/*.fleck")
file(GLOB_RECURSE model_sources CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/content/components/*.cpp")
file(GLOB tutorials CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/tutorials/*/*.*")
set(site_inputs "${CMAKE_CURRENT_BINARY_DIR}/site-inputs.txt")
file(GENERATE OUTPUT "${site_inputs}" CONTENT "${pages}\n${model_sources}\n")
set(generated_pages "${CMAKE_CURRENT_BINARY_DIR}/pages.inc")
set(generated_models "${CMAKE_CURRENT_BINARY_DIR}/example-models.inc")
add_custom_command(OUTPUT "${generated_pages}" "${generated_models}"
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/pages.py" "${fleckc}" "${generated_pages}" ${fleckc_runner} ${type_arguments}
  DEPENDS "${site_inputs}" ${tutorials} ${pages} ${model_sources} shell.fleck sdk-links.json tools/pages.py tools/playground.py content/examples.xml tools/api_zh.py ${fleckc_dependencies} VERBATIM)
add_custom_target(check_pages DEPENDS "${generated_pages}" "${generated_models}")

add_executable(doc_runtime main.cpp "${generated_pages}" "${generated_models}")
target_link_libraries(doc_runtime PRIVATE Sunfleck::sunfleck)
if(docs_input_controls)
  target_compile_definitions(doc_runtime PRIVATE DOCS_INPUT_CONTROLS)
endif()
target_include_directories(doc_runtime PRIVATE "${CMAKE_CURRENT_BINARY_DIR}" "${CMAKE_CURRENT_SOURCE_DIR}")
set(web "${CMAKE_CURRENT_BINARY_DIR}/web")
set(runtime "${CMAKE_CURRENT_BINARY_DIR}/runtime")
set_target_properties(doc_runtime PROPERTIES OUTPUT_NAME sunfleck SUFFIX .js
  RUNTIME_OUTPUT_DIRECTORY "${runtime}")
target_link_options(doc_runtime PRIVATE --no-entry
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web -sALLOW_MEMORY_GROWTH=1
  -sSTACK_SIZE=524288 -sSTACK_OVERFLOW_CHECK=1
  "-sEXPORTED_RUNTIME_METHODS=['HEAPU8','UTF8ToString']")

# Keep Python packages isolated from the SDK. An existing matching installation
# (including an offline PYTHONPATH) needs no download.
set(font_deps "${CMAKE_CURRENT_BINARY_DIR}/font-deps")
set(font_requirements "${CMAKE_CURRENT_SOURCE_DIR}/tools/requirements-fonts.txt")
set_property(DIRECTORY APPEND PROPERTY CMAKE_CONFIGURE_DEPENDS "${font_requirements}")
execute_process(COMMAND "${Python3_EXECUTABLE}" -c
  "import sys; sys.path.insert(0, sys.argv[1]); import fontTools; assert 'fonttools==' + fontTools.__version__ == open(sys.argv[2]).read().strip().lower()"
  "${font_deps}" "${font_requirements}" RESULT_VARIABLE missing_fonts ERROR_QUIET)
if(missing_fonts)
  execute_process(COMMAND "${Python3_EXECUTABLE}" -m pip install --disable-pip-version-check
    --target "${font_deps}" --upgrade --no-deps --only-binary=:all: --platform any -r "${font_requirements}"
    COMMAND_ERROR_IS_FATAL ANY)
endif()
set(font_outputs "${runtime}/font.otf" "${runtime}/mono.ttf" "${runtime}/coverage.json")
add_custom_command(OUTPUT ${font_outputs}
  COMMAND "${CMAKE_COMMAND}" -E env --modify "PYTHONPATH=path_list_prepend:${font_deps}" --
    "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/subset_fonts.py"
    --pages "${generated_pages}" --cjk "${SUNFLECK_DOC_FONT}" --mono "${SUNFLECK_DOC_MONO}" --output-dir "${runtime}"
  DEPENDS tools/subset_fonts.py "${font_requirements}" "${generated_pages}" application.inc main.cpp main.js
    ${model_sources} "${SUNFLECK_DOC_FONT}" "${SUNFLECK_DOC_MONO}" VERBATIM)

if(COMMAND sunfleck_enable_web_inspector)
  sunfleck_enable_web_inspector(doc_runtime "${web}")
elseif(CMAKE_BUILD_TYPE STREQUAL "Debug")
  message(FATAL_ERROR "Install a Wasm SDK with sunfleck_enable_web_inspector for Debug builds.")
endif()
add_custom_target(documentation ALL
  COMMAND "${Python3_EXECUTABLE}" "${CMAKE_CURRENT_SOURCE_DIR}/tools/bundle.py"
    "${runtime}" "${web}" "${Sunfleck_WEB_ASSETS}" "${SUNFLECK_DOC_FONT}" "$<CONFIG>"
  DEPENDS doc_runtime ${font_outputs} VERBATIM)
foreach(license IN ITEMS Microsoft-Fluent-System-Icons-LICENSE.txt SheenBidi-LICENSE.txt Sunfleck-LICENSE.txt)
  configure_file("${Sunfleck_WEB_ASSETS}/${license}" "${web}/licenses/${license}" COPYONLY)
endforeach()
set(decimal_license "${Sunfleck_WEB_ASSETS}/../licenses/Boost.Decimal-LICENSE")
if(EXISTS "${decimal_license}")
  configure_file("${decimal_license}" "${web}/licenses/Boost.Decimal-LICENSE.txt" COPYONLY)
endif()
foreach(license IN ITEMS OFL-CJK.txt OFL-Mono.txt)
  configure_file("assets/fonts/${license}" "${web}/licenses/${license}" COPYONLY)
endforeach()
configure_file(deploy/README.txt "${web}/DEPLOYMENT.txt" COPYONLY)
configure_file(deploy/nginx.conf "${web}/nginx.example.conf" COPYONLY)
