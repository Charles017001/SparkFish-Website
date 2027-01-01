#include "uci.hpp"

#include <cstdint>
#include <memory>
#include <sstream>
#include <string>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define SF_KEEPALIVE EMSCRIPTEN_KEEPALIVE
#else
#define SF_KEEPALIVE
#endif

namespace {
std::ostringstream g_uci_out;
std::unique_ptr<valkyrie::uci::UciEngine> g_engine;
std::string g_last_reply;
}  // namespace

extern "C" {

SF_KEEPALIVE void sf_init() {
    if (!g_engine) {
        valkyrie::attacks::kSliders.init();
        valkyrie::search::kLmrTable.init();
        valkyrie::search::kCuckooTable.init();
        g_uci_out.str("");
        g_uci_out.clear();
        g_engine = std::make_unique<valkyrie::uci::UciEngine>(g_uci_out);
        g_uci_out.str("");
        g_uci_out.clear();
    }
}

SF_KEEPALIVE int sf_load_nnue(const uint8_t* ptr, int size) {
    if (!g_engine) {
        sf_init();
    }
    if (!ptr || size <= 0) {
        return 0;
    }
    return g_engine->load_nnue_from_memory(ptr, static_cast<size_t>(size)) ? 1 : 0;
}

SF_KEEPALIVE int sf_is_nnue_loaded() {
    if (!g_engine) return 0;
    return g_engine->is_nnue_loaded() ? 1 : 0;
}

SF_KEEPALIVE const char* sf_uci_command(const char* cmd) {
    if (!g_engine) {
        sf_init();
    }
    g_uci_out.str("");
    g_uci_out.clear();
    if (cmd && *cmd) {
        (void)g_engine->process_command(std::string(cmd));
    }
    g_last_reply = g_uci_out.str();
    return g_last_reply.c_str();
}

}  // extern "C"
