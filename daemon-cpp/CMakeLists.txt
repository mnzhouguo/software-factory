cmake_minimum_required(VERSION 3.21)
project(oh_agent_daemon_cpp LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)
set(CMAKE_AUTORCC ON)
set(CMAKE_AUTOUIC ON)

find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets Network Svg)

add_executable(oh-agent-daemon
  src/main.cpp
  src/app/MainWindow.cpp
  src/app/MainWindow.h
  src/app/Icons.cpp
  src/app/Icons.h
  src/app/TechSidebar.cpp
  src/app/TechSidebar.h
  src/app/WindowChrome.cpp
  src/app/WindowChrome.h
  src/app/WorkerController.cpp
  src/app/WorkerController.h
  src/net/TcpClient.cpp
  src/net/TcpClient.h
  src/net/Protocol.cpp
  src/net/Protocol.h
  src/codex/CliConfig.cpp
  src/codex/CliConfig.h
  src/codex/CodexRunner.cpp
  src/codex/CodexRunner.h
  src/config/Settings.cpp
  src/config/Settings.h
  resources/resources.qrc
)

target_include_directories(oh-agent-daemon PRIVATE src)
target_link_libraries(oh-agent-daemon PRIVATE
  Qt6::Core
  Qt6::Gui
  Qt6::Widgets
  Qt6::Network
  Qt6::Svg
)

if(WIN32)
  set_target_properties(oh-agent-daemon PROPERTIES WIN32_EXECUTABLE TRUE)
  target_link_libraries(oh-agent-daemon PRIVATE dwmapi)
endif()

install(TARGETS oh-agent-daemon RUNTIME DESTINATION bin)
