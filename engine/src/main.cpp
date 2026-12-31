/**
 * @file main.cpp
 * @version SparkFish 4.1 Beta
 * @brief Baseline CPUID + OSXSAVE dispatcher for SparkFish automatch builds,
 *        plus single-instance embedded NNUE payload for non-MSVC targets and
 *        single-entry forwarding for non-x86-64 or single-tier builds.
 * @license GNU Affero General Public License v3.0 (AGPL-3.0)
 */

#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>

#if !defined(_MSC_VER) && defined(SPARKFISH_EMBED_NNUE)
#if !defined(SPARKFISH_EVALFILE)
#if defined(EVALFILE)
#define SPARKFISH_EVALFILE EVALFILE
#else
#define SPARKFISH_EVALFILE "Fish_123026FTRP3.bin"
#endif
#endif

// Embed the NNUE weight blob exactly once in main.cpp so all ISA tiers share one payload
#if defined(__APPLE__)
__asm__(
    ".section __TEXT,__const\n"
    ".balign 64\n"
    ".globl _sparkfish_embedded_nnue_start\n"
    "_sparkfish_embedded_nnue_start:\n"
    ".incbin \"" SPARKFISH_EVALFILE "\"\n"
    ".globl _sparkfish_embedded_nnue_end\n"
    "_sparkfish_embedded_nnue_end:\n"
    ".section __TEXT,__text\n"
);
#elif defined(_WIN32)
#if defined(_WIN64)
__asm__(
    ".section .rdata,\"dr\"\n"
    ".balign 64\n"
    ".globl sparkfish_embedded_nnue_start\n"
    "sparkfish_embedded_nnue_start:\n"
    ".incbin \"" SPARKFISH_EVALFILE "\"\n"
    ".globl sparkfish_embedded_nnue_end\n"
    "sparkfish_embedded_nnue_end:\n"
    ".text\n"
);
#else
__asm__(
    ".section .rdata,\"dr\"\n"
    ".balign 64\n"
    ".globl _sparkfish_embedded_nnue_start\n"
    "_sparkfish_embedded_nnue_start:\n"
    ".incbin \"" SPARKFISH_EVALFILE "\"\n"
    ".globl _sparkfish_embedded_nnue_end\n"
    "_sparkfish_embedded_nnue_end:\n"
    ".text\n"
);
#endif
#else
__asm__(
    ".section .rodata\n"
    ".balign 64\n"
    ".global sparkfish_embedded_nnue_start\n"
    "sparkfish_embedded_nnue_start:\n"
    ".incbin \"" SPARKFISH_EVALFILE "\"\n"
    ".global sparkfish_embedded_nnue_end\n"
    "sparkfish_embedded_nnue_end:\n"
    ".previous\n"
);
#endif
#endif

#if !defined(SPARKFISH_EMBED_ONLY)
#if (defined(__x86_64__) || defined(_M_X64)) && !defined(SPARKFISH_SINGLE_ARCH)

#if defined(_MSC_VER) || defined(_WIN32)
#include <intrin.h>
#else
#include <cpuid.h>
#endif

extern "C" {
int sparkfish_entry_avx512(int argc, char* argv[]);
int sparkfish_entry_bmi2(int argc, char* argv[]);
int sparkfish_entry_avx2(int argc, char* argv[]);
int sparkfish_entry_sse41(int argc, char* argv[]);
}

namespace {

struct CpuFeatures {
    char     vendor[13]{};
    uint32_t family    = 0;
    uint32_t model     = 0;
    bool     sse41     = false;
    bool     popcnt    = false;
    bool     fma       = false;
    bool     avx       = false;
    bool     osxsave   = false;
    bool     os_avx    = false;
    bool     os_avx512 = false;
    bool     avx2      = false;
    bool     bmi2      = false;
    bool     avx512f   = false;
    bool     avx512bw  = false;
    bool     avx512vl  = false;
    bool     avx512dq  = false;
    bool     slow_pext = false;
};

void query_cpuid(uint32_t leaf, uint32_t subleaf, uint32_t regs[4]) noexcept {
#if defined(_MSC_VER) || defined(_WIN32)
    int r[4] = {0, 0, 0, 0};
    __cpuidex(r, static_cast<int>(leaf), static_cast<int>(subleaf));
    regs[0] = static_cast<uint32_t>(r[0]);
    regs[1] = static_cast<uint32_t>(r[1]);
    regs[2] = static_cast<uint32_t>(r[2]);
    regs[3] = static_cast<uint32_t>(r[3]);
#else
    __cpuid_count(leaf, subleaf, regs[0], regs[1], regs[2], regs[3]);
#endif
}

uint64_t query_xcr0() noexcept {
#if defined(_MSC_VER) || defined(_WIN32)
    return _xgetbv(0);
#else
    uint32_t eax = 0, edx = 0;
    __asm__ __volatile__("xgetbv" : "=a"(eax), "=d"(edx) : "c"(0));
    return (static_cast<uint64_t>(edx) << 32U) | static_cast<uint64_t>(eax);
#endif
}

std::string read_env_arch() {
#if defined(_MSC_VER)
    char* buf = nullptr;
    size_t len = 0;
    if (_dupenv_s(&buf, &len, "SPARKFISH_ARCH") == 0 && buf != nullptr) {
        std::string val(buf);
        std::free(buf);
        return val;
    }
    return {};
#else
    const char* v = std::getenv("SPARKFISH_ARCH");
    return v ? std::string(v) : std::string{};
#endif
}

CpuFeatures detect_cpu_features() noexcept {
    CpuFeatures f{};
    uint32_t r[4] = {0, 0, 0, 0};

    query_cpuid(0, 0, r);
    const uint32_t max_leaf = r[0];
    std::memcpy(f.vendor + 0, &r[1], 4);
    std::memcpy(f.vendor + 4, &r[3], 4);
    std::memcpy(f.vendor + 8, &r[2], 4);
    f.vendor[12] = '\0';

    if (max_leaf >= 1) {
        query_cpuid(1, 0, r);
        const uint32_t base_family = (r[0] >> 8U) & 0xFU;
        const uint32_t ext_family  = (r[0] >> 20U) & 0xFFU;
        const uint32_t base_model  = (r[0] >> 4U) & 0xFU;
        const uint32_t ext_model   = (r[0] >> 16U) & 0xFU;
        f.family = (base_family == 0xFU) ? (base_family + ext_family) : base_family;
        f.model  = (base_family == 0x6U || base_family == 0xFU)
            ? ((ext_model << 4U) | base_model)
            : base_model;

        f.fma     = (r[2] & (1U << 12U)) != 0;
        f.sse41   = (r[2] & (1U << 19U)) != 0;
        f.popcnt  = (r[2] & (1U << 23U)) != 0;
        f.osxsave = (r[2] & (1U << 27U)) != 0;
        f.avx     = (r[2] & (1U << 28U)) != 0;

        if (f.osxsave && f.avx) {
            const uint64_t xcr0 = query_xcr0();
            f.os_avx    = (xcr0 & 0x6ULL) == 0x6ULL;
            f.os_avx512 = f.os_avx && ((xcr0 & 0xE0ULL) == 0xE0ULL);
        }
    }

    if (max_leaf >= 7) {
        query_cpuid(7, 0, r);
        f.avx2     = (r[1] & (1U << 5U))  != 0;
        f.bmi2     = (r[1] & (1U << 8U))  != 0;
        f.avx512f  = (r[1] & (1U << 16U)) != 0;
        f.avx512dq = (r[1] & (1U << 17U)) != 0;
        f.avx512bw = (r[1] & (1U << 30U)) != 0;
        f.avx512vl = (r[1] & (1U << 31U)) != 0;
    }

    // AMD Zen 1 / Zen+ / Zen 2 (Family 0x17) implement PEXT in microcode (~18 cycles), slower than magic multiply
    if (std::strcmp(f.vendor, "AuthenticAMD") == 0 && f.family == 0x17U) {
        f.slow_pext = true;
    }

    return f;
}

enum class ArchTier {
    Avx512,
    Bmi2,
    Avx2,
    Sse41
};

const char* tier_name(ArchTier t) noexcept {
    switch (t) {
        case ArchTier::Avx512: return "avx512";
        case ArchTier::Bmi2:   return "bmi2";
        case ArchTier::Avx2:   return "avx2";
        case ArchTier::Sse41:  return "sse41";
    }
    return "sse41";
}

bool tier_supported(ArchTier t, const CpuFeatures& f) noexcept {
    switch (t) {
        case ArchTier::Avx512:
            return f.os_avx512 && f.avx512f && f.avx512bw && f.avx512vl && f.avx512dq
                && f.avx2 && f.bmi2 && f.fma && f.popcnt;
        case ArchTier::Bmi2:
            return f.os_avx && f.avx2 && f.bmi2 && f.fma && f.popcnt;
        case ArchTier::Avx2:
            return f.os_avx && f.avx2 && f.fma && f.popcnt;
        case ArchTier::Sse41:
            return f.sse41 && f.popcnt;
    }
    return false;
}

ArchTier select_best_tier(const CpuFeatures& f) noexcept {
    if (tier_supported(ArchTier::Avx512, f) && !f.slow_pext) {
        return ArchTier::Avx512;
    }
    if (tier_supported(ArchTier::Bmi2, f) && !f.slow_pext) {
        return ArchTier::Bmi2;
    }
    if (tier_supported(ArchTier::Avx2, f)) {
        return ArchTier::Avx2;
    }
    return ArchTier::Sse41;
}

bool parse_tier(const char* s, ArchTier& out) noexcept {
    if (!s) return false;
    if (std::strcmp(s, "avx512") == 0) { out = ArchTier::Avx512; return true; }
    if (std::strcmp(s, "bmi2") == 0)   { out = ArchTier::Bmi2;   return true; }
    if (std::strcmp(s, "avx2") == 0)   { out = ArchTier::Avx2;   return true; }
    if (std::strcmp(s, "sse41") == 0)  { out = ArchTier::Sse41;  return true; }
    return false;
}

} // namespace

int main(int argc, char* argv[]) {
    const CpuFeatures feat = detect_cpu_features();
    ArchTier selected = select_best_tier(feat);

    const std::string env_arch = read_env_arch();
    if (!env_arch.empty()) {
        ArchTier forced{};
        if (parse_tier(env_arch.c_str(), forced)) {
            selected = forced;
        }
    }

    std::vector<char*> forwarded;
    forwarded.reserve(static_cast<size_t>(argc));
    forwarded.push_back(argv[0]);
    bool print_cpu_only = false;

    for (int i = 1; i < argc; ++i) {
        if (std::strcmp(argv[i], "--cpu") == 0) {
            print_cpu_only = true;
        } else if (std::strncmp(argv[i], "--arch=", 7) == 0) {
            ArchTier forced{};
            if (parse_tier(argv[i] + 7, forced)) {
                selected = forced;
            } else {
                std::fprintf(stderr, "Unknown architecture tier: %s (expected avx512|bmi2|avx2|sse41)\n", argv[i] + 7);
                return 1;
            }
        } else {
            forwarded.push_back(argv[i]);
        }
    }

    if (print_cpu_only) {
        std::printf(
            "Vendor=%s Family=0x%X Model=0x%X | SSE4.1=%d POPCNT=%d FMA=%d AVX2=%d BMI2=%d AVX512=%d SlowPEXT=%d | Selected=%s\n",
            feat.vendor, feat.family, feat.model,
            feat.sse41 ? 1 : 0, feat.popcnt ? 1 : 0, feat.fma ? 1 : 0,
            (feat.os_avx && feat.avx2) ? 1 : 0, feat.bmi2 ? 1 : 0,
            (feat.os_avx512 && feat.avx512f && feat.avx512bw && feat.avx512vl && feat.avx512dq) ? 1 : 0,
            feat.slow_pext ? 1 : 0,
            tier_name(selected));
        return 0;
    }

    if (!tier_supported(selected, feat)) {
        std::fprintf(stderr, "Error: CPU does not support required instruction set tier '%s'.\n", tier_name(selected));
        return 1;
    }

    const int f_argc = static_cast<int>(forwarded.size());
    char** f_argv = forwarded.data();

    switch (selected) {
        case ArchTier::Avx512: return sparkfish_entry_avx512(f_argc, f_argv);
        case ArchTier::Bmi2:   return sparkfish_entry_bmi2(f_argc, f_argv);
        case ArchTier::Avx2:   return sparkfish_entry_avx2(f_argc, f_argv);
        case ArchTier::Sse41:  return sparkfish_entry_sse41(f_argc, f_argv);
    }
    return 1;
}

#else

extern "C" int sparkfish_entry_default(int argc, char* argv[]);

int main(int argc, char* argv[]) {
    return sparkfish_entry_default(argc, argv);
}

#endif
#endif
