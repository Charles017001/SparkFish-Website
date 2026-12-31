/**
 * @file nnue.hpp
 * @version SparkFish 4.1 Beta
 * @brief SparkFish C++20 Chess Engine - Input-PSQT + CReLU Pairwise Mixed-Precision Deep NNUE:
 *        Inputs (86,896 dims):
 *          [A] PSQ (HalfKAv2_hm) : 32 mirrored king buckets x 704 = 22,528 (int16, QA=254)
 *          [B] FullThreats       : 59,808 (int8, QT=127; << 1 == QA=254)
 *          [C] PP_3Wide          :  4,560 (int8, QT=127; concatenated after FullThreats)
 *        Track 1 (Input-Level Linear PSQT, bypasses FT activation):
 *          PSQT : 86,896 -> 8 (int16, Q_PSQT=1024), output = stm_psqt[ob] - ntm_psqt[ob]
 *        Track 2 (Dual-Perspective CReLU Pairwise FT + Deep Head, x 8 Output Buckets):
 *          FT   : 86,896 -> 1024 -> CReLU Pairwise(512) -> concat(stm, ntm) = 1024 u8 in [0..126]
 *          L1   : 1024 -> 32 (int8, Q1=64) -> CReLU(32) || SCReLU(32) = 64
 *          L2   :   64 -> 32 (float32)     -> SCReLU(32)
 *          L3   :   32 ->  1 (float32)
 *          Output = PSQT + L3 (113,773,344 B / 108.50 MiB)
 * @standard C++20 (-std=c++20 / /std:c++20)
 * @license GNU Affero General Public License v3.0 (AGPL-3.0)
 */

#pragma once

#include "movegen.hpp"

#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <memory>
#include <string>
#include <vector>

#if defined(__x86_64__) || defined(_M_X64) || defined(__i386__) || defined(_M_IX86)
#include <immintrin.h>
#elif defined(__ARM_NEON) || defined(__aarch64__)
#include <arm_neon.h>
#endif

#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#endif

#if !defined(_MSC_VER) && defined(SPARKFISH_EMBED_NNUE)
extern "C" {
    extern const uint8_t sparkfish_embedded_nnue_start[];
    extern const uint8_t sparkfish_embedded_nnue_end[];
}
#endif

namespace valkyrie::nnue {

// 1. Network Topology Constants & Binary Contract

inline constexpr size_t  kNumInputBuckets  = 32;
inline constexpr size_t  kPsqPlanes        = 11; // own P..Q (0..4), opp P..K (5..10)
inline constexpr size_t  kPsqBucketDims    = kPsqPlanes * 64; // 704
inline constexpr size_t  kPsqInputDims     = kNumInputBuckets * kPsqBucketDims; // 22,528
inline constexpr size_t  kThreatInputDims  = 59808;
inline constexpr size_t  kPpInputDims      = 4560; // 96 * 95 / 2
inline constexpr size_t  kAuxInputDims     = kThreatInputDims + kPpInputDims; // 64,368
inline constexpr size_t  kFtInputDims      = kPsqInputDims + kAuxInputDims; // 86,896

inline constexpr size_t  kFtHalfDims       = 1024;
inline constexpr size_t  kFtPairDims       = kFtHalfDims / 2; // Split-half CReLU Pairwise: 512 per perspective
inline constexpr size_t  kL1In             = kFtPairDims * 2; // Dual-perspective Pairwise: 512 * 2 = 1024
inline constexpr size_t  kL1Blocks4        = kL1In / 4;       // 256 4-byte blocks for NNZ sparsity
inline constexpr size_t  kL2Size           = 32;
inline constexpr size_t  kL2ActSize        = kL2Size * 2; // CReLU(32) || SCReLU(32) = 64
inline constexpr size_t  kL3Size           = 32;
inline constexpr size_t  kNumOutputBuckets = 8;

inline constexpr int32_t kQA        = 254;
inline constexpr int32_t kQT        = 127;
inline constexpr int32_t kFtShift   = 9;    // (254 * 254) >> 9 = 126
inline constexpr int32_t kQPsqt     = 1024; // Input-level linear PSQT (86,896 x 8) i16 quantisation
inline constexpr int32_t kQ1        = 64;
inline constexpr int64_t kEvalScale = 220;

inline constexpr float kPsqtDequant = 1.0f / static_cast<float>(kQPsqt);
inline constexpr float kHeadDequant =
    1.0f / ((static_cast<float>(kQA) * static_cast<float>(kQA) / static_cast<float>(1U << kFtShift))
          * static_cast<float>(kQ1));

// Exact raw payload size
inline constexpr size_t kRawFileSize =
    kPsqInputDims * kFtHalfDims * sizeof(int16_t)
  + kAuxInputDims * kFtHalfDims * sizeof(int8_t)
  + kFtHalfDims * sizeof(int16_t)
  + kFtInputDims * kNumOutputBuckets * sizeof(int16_t)
  + kNumOutputBuckets * kL2Size * kL1In * sizeof(int8_t)
  + kNumOutputBuckets * kL2Size * sizeof(float)
  + kNumOutputBuckets * kL3Size * kL2ActSize * sizeof(float)
  + kNumOutputBuckets * kL3Size * sizeof(float)
  + kNumOutputBuckets * kL3Size * sizeof(float)
  + kNumOutputBuckets * sizeof(float);

inline constexpr size_t kPaddedFileSize   = ((kRawFileSize + 63ULL) / 64ULL) * 64ULL;
inline constexpr size_t kExpectedFileSize = kRawFileSize;

static_assert(kPsqInputDims == 22528ULL, "Unexpected PSQ input dims");
static_assert(kAuxInputDims == 64368ULL, "Unexpected Aux input dims");
static_assert(kFtInputDims == 86896ULL, "Unexpected FT input dims");
static_assert(kRawFileSize == 113773344ULL, "Unexpected SparkFish Pairwise Deep FullThreats NNUE raw file size");
static_assert(kQA == kQT * 2, "QA must equal 2 * QT for shift-by-1 mixed precision");

// 1.1 Perspective & 32-Bucket Mirrored King Indexing

[[nodiscard]] constexpr uint8_t bullet_h_flip(Color perspective, Square ksq) noexcept {
    const uint8_t rel_ksq = (perspective == Color::White)
        ? sq_index(ksq)
        : static_cast<uint8_t>(sq_index(ksq) ^ 56U);
    return ((rel_ksq & 7U) > 3U) ? 7U : 0U;
}

[[nodiscard]] constexpr uint8_t perspective_orient(Color perspective, Square ksq) noexcept {
    const uint8_t v_flip = (perspective == Color::Black) ? 56U : 0U;
    return static_cast<uint8_t>(v_flip ^ bullet_h_flip(perspective, ksq));
}

// Compute king input bucket [0..31] for the given perspective
[[nodiscard]] constexpr int bullet_king_bucket(Color perspective, Square ksq) noexcept {
    const uint8_t rel_ksq = (perspective == Color::White)
        ? sq_index(ksq)
        : static_cast<uint8_t>(sq_index(ksq) ^ 56U);
    const uint8_t h_flip  = ((rel_ksq & 7U) > 3U) ? 7U : 0U;
    const uint8_t mir_ksq = static_cast<uint8_t>(rel_ksq ^ h_flip);
    return static_cast<int>((mir_ksq >> 3U) * 4U + (mir_ksq & 3U));
}

[[nodiscard]] constexpr bool king_bucket_changed(Color perspective, Square old_ksq, Square new_ksq) noexcept {
    return bullet_king_bucket(perspective, old_ksq) != bullet_king_bucket(perspective, new_ksq) ||
           bullet_h_flip(perspective, old_ksq) != bullet_h_flip(perspective, new_ksq);
}

// Compute PSQ feature index in [0..22527], or -1 for own king (encoded by king bucket)
[[nodiscard]] constexpr int bullet_feature_index(
    Color perspective, Square ksq, int bucket, Piece p, Square sq) noexcept
{
    const PieceType pt = piece_type(p);
    const Color pc     = piece_color(p);
    if (pt == PieceType::King && pc == perspective) {
        return -1;
    }
    int plane = 0;
    if (pc == perspective) {
        plane = static_cast<int>(pt); // P=0, N=1, B=2, R=3, Q=4
    } else {
        plane = 5 + static_cast<int>(pt); // opp P..K = 5..10
    }
    const uint8_t rel_sq = static_cast<uint8_t>(sq_index(sq) ^ perspective_orient(perspective, ksq));
    return bucket * static_cast<int>(kPsqBucketDims) + plane * 64 + static_cast<int>(rel_sq);
}

[[nodiscard]] constexpr int select_output_bucket(int piece_count) noexcept {
    constexpr int kDivisor = (32 + static_cast<int>(kNumOutputBuckets) - 1) / static_cast<int>(kNumOutputBuckets);
    const int clamped = std::clamp(piece_count, 2, 32);
    return std::min((clamped - 2) / kDivisor, static_cast<int>(kNumOutputBuckets) - 1);
}

// 1.2 Compile-Time FullThreats (59,808) + PP_3Wide (4,560) Tables
//     Compact non-king piece id: 0..4 = White P..Q, 5..9 = Black P..Q

inline constexpr std::array<uint32_t, 10> kNumValidTargets = {4, 10, 8, 8, 10, 4, 10, 8, 8, 10};

inline constexpr std::array<std::array<int, 5>, 5> kThreatMap = {{
    {{-1,  0, -1,  1, -1}}, // P -> N, R
    {{ 0,  1,  2,  3,  4}}, // N -> P, N, B, R, Q
    {{ 0,  1,  2,  3, -1}}, // B -> P, N, B, R
    {{ 0,  1,  2,  3, -1}}, // R -> P, N, B, R
    {{ 0,  1,  2,  3,  4}}, // Q -> P, N, B, R, Q
}};

[[nodiscard]] constexpr int compact_nonking_piece(Piece p) noexcept {
    const PieceType pt = piece_type(p);
    if (pt == PieceType::None || pt == PieceType::King) return -1;
    return (piece_color(p) == Color::Black ? 5 : 0) + static_cast<int>(pt);
}

[[nodiscard]] constexpr int rel_nonking_piece(int abs_p, Color perspective) noexcept {
    if (perspective == Color::White) return abs_p;
    return (abs_p < 5) ? (abs_p + 5) : (abs_p - 5);
}

[[nodiscard]] constexpr uint64_t ct_pseudo_attacks(size_t piece, size_t sq) noexcept {
    const size_t pt = piece % 5U;
    const bool is_opp = piece >= 5U;
    const int r0 = static_cast<int>(sq >> 3U);
    const int f0 = static_cast<int>(sq & 7U);
    uint64_t bb = 0ULL;

    if (pt == 0U) {
        const int nr = is_opp ? (r0 - 1) : (r0 + 1);
        if (nr >= 0 && nr < 8) {
            if (f0 > 0) bb |= 1ULL << (static_cast<size_t>(nr) * 8U + static_cast<size_t>(f0 - 1));
            if (f0 < 7) bb |= 1ULL << (static_cast<size_t>(nr) * 8U + static_cast<size_t>(f0 + 1));
        }
        return bb;
    }
    if (pt == 1U) {
        constexpr int dr[8] = {2, 2, -2, -2, 1, 1, -1, -1};
        constexpr int df[8] = {1, -1, 1, -1, 2, -2, 2, -2};
        for (int i = 0; i < 8; ++i) {
            const int nr = r0 + dr[i];
            const int nf = f0 + df[i];
            if (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
                bb |= 1ULL << (static_cast<size_t>(nr) * 8U + static_cast<size_t>(nf));
            }
        }
        return bb;
    }
    const bool do_diag = (pt == 2U || pt == 4U);
    const bool do_orth = (pt == 3U || pt == 4U);
    for (size_t to = 0; to < 64U; ++to) {
        if (to == sq) continue;
        const int dr = static_cast<int>(to >> 3U) - r0;
        const int df = static_cast<int>(to & 7U) - f0;
        const bool diag = (dr == df || dr == -df);
        const bool orth = (dr == 0 || df == 0);
        if ((do_diag && diag) || (do_orth && orth)) {
            bb |= 1ULL << to;
        }
    }
    return bb;
}

[[nodiscard]] constexpr uint32_t ct_popcount64(uint64_t x) noexcept {
    uint32_t c = 0;
    while (x != 0ULL) {
        x &= (x - 1ULL);
        ++c;
    }
    return c;
}

struct FullThreatsTables {
    std::array<std::array<std::array<uint32_t, 2>, 10>, 10> index_lut1{};
    std::array<std::array<uint32_t, 64>, 10>                offsets{};
    // Compact 16 KB L1D-resident LUT for non-pawn pieces (0=N, 1=B, 2=R, 3=Q); pawns compute rank-order in O(1)
    std::array<std::array<std::array<uint8_t, 64>, 64>, 4>  index_lut2{};
    std::array<uint64_t, 64>                                pawn_pair_bb{};
    uint32_t                                                total_dims = 0;
};

inline constexpr std::array<uint8_t, 10> kSwapNonKingColor = {5, 6, 7, 8, 9, 0, 1, 2, 3, 4};

[[nodiscard]] constexpr FullThreatsTables build_full_threats_tables() noexcept {
    FullThreatsTables t{};
    for (size_t a = 0; a < 10; ++a)
        for (size_t b = 0; b < 10; ++b)
            t.index_lut1[a][b][0] = t.index_lut1[a][b][1] = static_cast<uint32_t>(kThreatInputDims);

    std::array<uint32_t, 10> helper_piece_off{};
    std::array<uint32_t, 10> helper_cum_off{};
    uint32_t cum_off = 0;

    for (size_t p = 0; p < 10; ++p) {
        uint32_t piece_off = 0;
        const size_t pt = p % 5U;
        for (size_t sq = 0; sq < 64; ++sq) {
            t.offsets[p][sq] = piece_off;
            const uint64_t att = ct_pseudo_attacks(p, sq);
            uint8_t running_cnt = 0;
            for (size_t to = 0; to < 64; ++to) {
                if (p >= 1U && p <= 4U) {
                    t.index_lut2[p - 1U][sq][to] = running_cnt;
                }
                if ((att & (1ULL << to)) != 0ULL) {
                    ++running_cnt;
                }
            }
            if (pt != 0U || (sq >= 8U && sq <= 55U)) {
                piece_off += running_cnt;
            }
        }
        helper_piece_off[p] = piece_off;
        helper_cum_off[p] = cum_off;
        cum_off += kNumValidTargets[p] * piece_off;
    }

    for (size_t att = 0; att < 10; ++att) {
        const size_t att_c = att / 5U;
        const size_t att_pt = att % 5U;
        for (size_t tgt = 0; tgt < 10; ++tgt) {
            const size_t tgt_c = tgt / 5U;
            const size_t tgt_pt = tgt % 5U;
            const bool enemy = (att_c != tgt_c);
            const int map = kThreatMap[att_pt][tgt_pt];
            const bool semi_excluded = (att_pt == tgt_pt) && (enemy || att_pt != 0U);
            if (map >= 0) {
                const uint32_t half = kNumValidTargets[att] / 2U;
                const uint32_t feat = helper_cum_off[att]
                    + (static_cast<uint32_t>(tgt_c) * half + static_cast<uint32_t>(map)) * helper_piece_off[att];
                t.index_lut1[att][tgt][0] = feat;
                t.index_lut1[att][tgt][1] = semi_excluded ? static_cast<uint32_t>(kThreatInputDims) : feat;
            }
        }
    }

    for (size_t sq = 0; sq < 64; ++sq) {
        const int f = static_cast<int>(sq & 7U);
        uint64_t mask = 0ULL;
        for (size_t s2 = 8; s2 < 56; ++s2) {
            const int f2 = static_cast<int>(s2 & 7U);
            const int df = (f2 >= f) ? (f2 - f) : (f - f2);
            if (s2 != sq && df <= 1) {
                mask |= 1ULL << s2;
            }
        }
        t.pawn_pair_bb[sq] = mask;
    }

    t.total_dims = cum_off;
    return t;
}

inline constexpr FullThreatsTables kFullThreats = build_full_threats_tables();
static_assert(kFullThreats.total_dims == kThreatInputDims, "FullThreats table dims != 59808");

// Returns threat index in [0..59807], or kThreatInputDims if excluded (pre-hoisted orientation & color swap)
[[nodiscard]] inline uint32_t full_threat_index_fast(
    uint8_t orient, bool swap_color, int att_abs_p, Square from, int tgt_abs_p, Square to) noexcept
{
    const uint8_t fo   = static_cast<uint8_t>(sq_index(from) ^ orient);
    const uint8_t to_o = static_cast<uint8_t>(sq_index(to)   ^ orient);
    const size_t att_rel = swap_color ? static_cast<size_t>(kSwapNonKingColor[static_cast<size_t>(att_abs_p)]) : static_cast<size_t>(att_abs_p);
    const size_t tgt_rel = swap_color ? static_cast<size_t>(kSwapNonKingColor[static_cast<size_t>(tgt_abs_p)]) : static_cast<size_t>(tgt_abs_p);

    const uint32_t base = kFullThreats.index_lut1[att_rel][tgt_rel][fo < to_o ? 1U : 0U];
    if (base >= kThreatInputDims) return static_cast<uint32_t>(kThreatInputDims);
    const size_t att_pt = att_rel % 5U;
    const uint32_t local_idx = (att_pt == 0U)
        ? (((fo & 7U) != 0U && (to_o & 7U) > (fo & 7U)) ? 1U : 0U)
        : static_cast<uint32_t>(kFullThreats.index_lut2[att_pt - 1U][fo][to_o]);
    return base + kFullThreats.offsets[att_rel][fo] + local_idx;
}

[[nodiscard]] inline uint32_t full_threat_index(
    Color perspective, Square ksq, int att_abs_p, Square from, int tgt_abs_p, Square to) noexcept
{
    return full_threat_index_fast(
        perspective_orient(perspective, ksq), perspective == Color::Black, att_abs_p, from, tgt_abs_p, to);
}

// Returns PP_3Wide index in aux_ft_weights space: [59808..64367]
[[nodiscard]] inline uint32_t pp_3wide_aux_index(
    Color perspective, Square ksq, Color c_a, Square sq_a, Color c_b, Square sq_b) noexcept
{
    const uint8_t orient = perspective_orient(perspective, ksq);
    const uint32_t a_o = static_cast<uint32_t>(sq_index(sq_a) ^ orient);
    const uint32_t b_o = static_cast<uint32_t>(sq_index(sq_b) ^ orient);
    assert(a_o >= 8U && a_o < 56U && b_o >= 8U && b_o < 56U);
    const uint32_t rel_ca = (c_a == perspective) ? 0U : 1U;
    const uint32_t rel_cb = (c_b == perspective) ? 0U : 1U;
    const uint32_t id_a = 48U * rel_ca + (a_o - 8U);
    const uint32_t id_b = 48U * rel_cb + (b_o - 8U);
    const uint32_t hi = (id_a > id_b) ? id_a : id_b;
    const uint32_t lo = (id_a > id_b) ? id_b : id_a;
    return static_cast<uint32_t>(kThreatInputDims) + (hi * (hi - 1U)) / 2U + lo;
}

// 2. Dual-Perspective Incremental Accumulator & DirtyFeatures Delta Tracking

struct alignas(64) Accumulator {
    alignas(64) std::array<int16_t, kFtHalfDims>       white{};
    alignas(64) std::array<int16_t, kFtHalfDims>       black{};
    alignas(32) std::array<int32_t, kNumOutputBuckets> psqt_white{};
    alignas(32) std::array<int32_t, kNumOutputBuckets> psqt_black{};
    Square white_king_sq = Square::None;
    Square black_king_sq = Square::None;
    int    white_bucket = -1;
    int    black_bucket = -1;
    bool   computed_white = false;
    bool   computed_black = false;

    [[nodiscard]] constexpr std::array<int16_t, kFtHalfDims>& operator[](Color c) noexcept {
        return (c == Color::White) ? white : black;
    }

    [[nodiscard]] constexpr const std::array<int16_t, kFtHalfDims>& operator[](Color c) const noexcept {
        return (c == Color::White) ? white : black;
    }

    [[nodiscard]] constexpr std::array<int32_t, kNumOutputBuckets>& psqt(Color c) noexcept {
        return (c == Color::White) ? psqt_white : psqt_black;
    }

    [[nodiscard]] constexpr const std::array<int32_t, kNumOutputBuckets>& psqt(Color c) const noexcept {
        return (c == Color::White) ? psqt_white : psqt_black;
    }
};

// Perspective-independent FullThreats delta packed in 32 bits
struct ThreatDelta {
    uint32_t packed = 0U;

    constexpr ThreatDelta() noexcept = default;
    constexpr ThreatDelta(int att_abs_p, Square from_sq, int tgt_abs_p, Square to_sq) noexcept
        : packed(static_cast<uint32_t>(att_abs_p & 15)
               | (static_cast<uint32_t>(sq_index(from_sq)) << 4U)
               | (static_cast<uint32_t>(tgt_abs_p & 15) << 10U)
               | (static_cast<uint32_t>(sq_index(to_sq)) << 14U)) {}

    [[nodiscard]] constexpr int    att_abs_p() const noexcept { return static_cast<int>(packed & 15U); }
    [[nodiscard]] constexpr Square from_sq()   const noexcept { return static_cast<Square>((packed >> 4U) & 63U); }
    [[nodiscard]] constexpr int    tgt_abs_p() const noexcept { return static_cast<int>((packed >> 10U) & 15U); }
    [[nodiscard]] constexpr Square to_sq()     const noexcept { return static_cast<Square>((packed >> 14U) & 63U); }
};

struct DirtyFeatures {
    static constexpr size_t kMaxChanged       = 2;
    static constexpr size_t kMaxThreatChanged = 64;

    struct PieceSq {
        Piece  piece = Piece::None;
        Square sq    = Square::None;
    };

    std::array<PieceSq, kMaxChanged>           removed;
    std::array<PieceSq, kMaxChanged>           added;
    std::array<ThreatDelta, kMaxThreatChanged> rem_threats;
    std::array<ThreatDelta, kMaxThreatChanged> add_threats;
    Bitboard pawns_before[2] = { Bitboard(0ULL), Bitboard(0ULL) };
    Bitboard pawns_after[2]  = { Bitboard(0ULL), Bitboard(0ULL) };
    uint8_t num_removed      = 0;
    uint8_t num_added        = 0;
    uint8_t num_rem_threats  = 0;
    uint8_t num_add_threats  = 0;
    bool    white_king_moved = false;
    bool    black_king_moved = false;
    bool    threats_computed = false;
    bool    pawns_changed    = false;

    constexpr void reset_psq() noexcept {
        num_removed      = 0;
        num_added        = 0;
        num_rem_threats  = 0;
        num_add_threats  = 0;
        white_king_moved = false;
        black_king_moved = false;
        threats_computed = false;
        pawns_changed    = false;
    }

    constexpr void add_removed(Piece p, Square s) noexcept {
        assert(num_removed < kMaxChanged);
        removed[num_removed++] = PieceSq{p, s};
    }

    constexpr void add_added(Piece p, Square s) noexcept {
        assert(num_added < kMaxChanged);
        added[num_added++] = PieceSq{p, s};
    }

    constexpr void add_rem_threat(int att_abs_p, Square from_sq, int tgt_abs_p, Square to_sq) noexcept {
        if (num_rem_threats < kMaxThreatChanged) {
            rem_threats[num_rem_threats++] = ThreatDelta(att_abs_p, from_sq, tgt_abs_p, to_sq);
        }
    }

    constexpr void add_add_threat(int att_abs_p, Square from_sq, int tgt_abs_p, Square to_sq) noexcept {
        if (num_add_threats < kMaxThreatChanged) {
            add_threats[num_add_threats++] = ThreatDelta(att_abs_p, from_sq, tgt_abs_p, to_sq);
        }
    }
};

[[nodiscard]] inline Bitboard piece_attacks_pt(int abs_p, Square from, Bitboard occ) noexcept {
    const int pt = abs_p % 5;
    switch (pt) {
        case 0: return attacks::pawn_attacks(abs_p < 5 ? Color::White : Color::Black, from);
        case 1: return attacks::knight_attacks(from);
        case 2: return attacks::bishop_attacks(from, occ);
        case 3: return attacks::rook_attacks(from, occ);
        case 4: return attacks::queen_attacks(from, occ);
        default: return Bitboard(0ULL);
    }
}

[[nodiscard]] inline Bitboard valid_targets_mask(int pt, Bitboard non_king_p, Bitboard p_n, Bitboard p_b, Bitboard p_r, Bitboard p_q) noexcept {
    switch (pt) {
        case 0: return p_n | p_r;
        case 1:
        case 4: return non_king_p | p_n | p_b | p_r | p_q;
        case 2:
        case 3: return non_king_p | p_n | p_b | p_r;
        default: return Bitboard(0ULL);
    }
}

// Populate exact FullThreats & PP_3Wide deltas into df given pos_after and df.removed/added.
// Uses a 4-PEXT ray-pass incremental algorithm (2 slider lookups per changed square):
//   - Quiet moves  : remove(from) + add(to)            -> 4 PEXT calls total
//   - Captures     : remove(from) + replace(victim->added at to) -> 4 PEXT calls total (no X-ray churn at to)
//   - EP / Castling: sequential board-patched telescoping remove/add steps
inline void populate_threat_deltas(const Position& pos_after, DirtyFeatures& df) noexcept {
    df.num_rem_threats  = 0;
    df.num_add_threats  = 0;
    df.threats_computed = true;

    // 0. Record pawn bitboards before/after for PP_3Wide zero-cost fast-path
    df.pawns_after[0]  = pos_after.pieces(Color::White, PieceType::Pawn);
    df.pawns_after[1]  = pos_after.pieces(Color::Black, PieceType::Pawn);
    df.pawns_before[0] = df.pawns_after[0];
    df.pawns_before[1] = df.pawns_after[1];

    Bitboard removed_sq_mask(0ULL);
    Bitboard added_sq_mask(0ULL);
    for (uint8_t a = 0; a < df.num_added; ++a) {
        added_sq_mask.set(df.added[a].sq);
        if (piece_type(df.added[a].piece) == PieceType::Pawn) {
            df.pawns_before[static_cast<size_t>(piece_color(df.added[a].piece))].clear(df.added[a].sq);
        }
    }
    for (uint8_t r = 0; r < df.num_removed; ++r) {
        removed_sq_mask.set(df.removed[r].sq);
        if (piece_type(df.removed[r].piece) == PieceType::Pawn) {
            df.pawns_before[static_cast<size_t>(piece_color(df.removed[r].piece))].set(df.removed[r].sq);
        }
    }
    df.pawns_changed = (df.pawns_before[0] != df.pawns_after[0]) || (df.pawns_before[1] != df.pawns_after[1]);

    if ((removed_sq_mask | added_sq_mask).empty()) return;

    const Bitboard occ_after = pos_after.occupancy();
    Bitboard cur_occ = (occ_after & ~added_sq_mask) | removed_sq_mask;
    Bitboard cur_wp  = df.pawns_before[0];
    Bitboard cur_bp  = df.pawns_before[1];
    Bitboard cur_n   = pos_after.pieces(Color::White, PieceType::Knight) | pos_after.pieces(Color::Black, PieceType::Knight);
    Bitboard cur_b   = pos_after.pieces(Color::White, PieceType::Bishop) | pos_after.pieces(Color::Black, PieceType::Bishop);
    Bitboard cur_r   = pos_after.pieces(Color::White, PieceType::Rook)   | pos_after.pieces(Color::Black, PieceType::Rook);
    Bitboard cur_q   = pos_after.pieces(Color::White, PieceType::Queen)  | pos_after.pieces(Color::Black, PieceType::Queen);

    auto toggle_bb = [&](Piece p, Square sq) noexcept {
        switch (piece_type(p)) {
            case PieceType::Pawn:
                if (piece_color(p) == Color::White) cur_wp.toggle(sq);
                else                                cur_bp.toggle(sq);
                break;
            case PieceType::Knight: cur_n.toggle(sq); break;
            case PieceType::Bishop: cur_b.toggle(sq); break;
            case PieceType::Rook:   cur_r.toggle(sq); break;
            case PieceType::Queen:  cur_q.toggle(sq); break;
            default: break;
        }
    };

    for (uint8_t a = 0; a < df.num_added; ++a) {
        const Square sq = df.added[a].sq;
        switch (piece_type(df.added[a].piece)) {
            case PieceType::Knight: cur_n.clear(sq); break;
            case PieceType::Bishop: cur_b.clear(sq); break;
            case PieceType::Rook:   cur_r.clear(sq); break;
            case PieceType::Queen:  cur_q.clear(sq); break;
            default: break;
        }
    }
    for (uint8_t r = 0; r < df.num_removed; ++r) {
        const Square sq = df.removed[r].sq;
        switch (piece_type(df.removed[r].piece)) {
            case PieceType::Knight: cur_n.set(sq); break;
            case PieceType::Bishop: cur_b.set(sq); break;
            case PieceType::Rook:   cur_r.set(sq); break;
            case PieceType::Queen:  cur_q.set(sq); break;
            default: break;
        }
    }

    // Core atomic step: apply removing (IsAdd=false) or adding (IsAdd=true) piece `p` at square `sq`
    // using only 2 PEXT lookups (bishop + rook at `sq`) and ray_pass_bb for discovered/blocked X-rays.
    // When `other_sq != Square::None` (quiet move), skips self-cancelling X-ray pairs whose ray passes through `other_sq`.
    auto apply_single = [&]<bool IsAdd, typename GetPieceFn>(Piece p, Square sq, Square other_sq, GetPieceFn&& get_piece) noexcept {
        const int p_abs = compact_nonking_piece(p);
        const int p_pt  = (p_abs >= 0) ? (p_abs % 5) : -1;

        const Bitboard b_att = attacks::bishop_attacks(sq, cur_occ);
        const Bitboard r_att = attacks::rook_attacks(sq, cur_occ);

        // 1. Outgoing threats from sq (reuses b_att / r_att for sliding pieces)
        if (p_abs >= 0) {
            Bitboard out_att(0ULL);
            switch (p_pt) {
                case 0: out_att = attacks::pawn_attacks(p_abs < 5 ? Color::White : Color::Black, sq); break;
                case 1: out_att = attacks::knight_attacks(sq); break;
                case 2: out_att = b_att; break;
                case 3: out_att = r_att; break;
                case 4: out_att = b_att | r_att; break;
                default: break;
            }
            const Bitboard tgts = valid_targets_mask(p_pt, cur_wp | cur_bp, cur_n, cur_b, cur_r, cur_q);
            Bitboard hits = out_att & tgts;
            while (hits.any()) {
                const Square to = hits.pop_lsb();
                const int tgt_p = compact_nonking_piece(get_piece(to));
                assert(tgt_p >= 0);
                if constexpr (IsAdd) df.add_add_threat(p_abs, sq, tgt_p, to);
                else                 df.add_rem_threat(p_abs, sq, tgt_p, to);
            }
        }

        // 2. Incoming pawn/knight threats to sq (only when sq holds a non-king piece)
        if (p_abs >= 0) {
            if (p_pt == 1 || p_pt == 3) {
                Bitboard wp = attacks::pawn_attacks(Color::Black, sq) & cur_wp;
                while (wp.any()) {
                    const Square from = wp.pop_lsb();
                    if constexpr (IsAdd) df.add_add_threat(0, from, p_abs, sq);
                    else                 df.add_rem_threat(0, from, p_abs, sq);
                }
                Bitboard bp = attacks::pawn_attacks(Color::White, sq) & cur_bp;
                while (bp.any()) {
                    const Square from = bp.pop_lsb();
                    if constexpr (IsAdd) df.add_add_threat(5, from, p_abs, sq);
                    else                 df.add_rem_threat(5, from, p_abs, sq);
                }
            }
            Bitboard kn = attacks::knight_attacks(sq) & cur_n;
            while (kn.any()) {
                const Square from = kn.pop_lsb();
                const int att_p = compact_nonking_piece(get_piece(from));
                if constexpr (IsAdd) df.add_add_threat(att_p, from, p_abs, sq);
                else                 df.add_rem_threat(att_p, from, p_abs, sq);
            }
        }

        // 3. Incoming slider threats to sq AND X-ray slider rays revealed (remove) or blocked (add) through sq
        const Bitboard b_occ = b_att & cur_occ;
        Bitboard diag_sl = b_occ & (cur_b | cur_q);
        while (diag_sl.any()) {
            const Square sl = diag_sl.pop_lsb();
            const int sl_p  = compact_nonking_piece(get_piece(sl));
            const int sl_pt = sl_p % 5;
            if (p_abs >= 0 && (sl_pt == 4 || p_pt != 4)) {
                if constexpr (IsAdd) df.add_add_threat(sl_p, sl, p_abs, sq);
                else                 df.add_rem_threat(sl_p, sl, p_abs, sq);
            }
            const Bitboard xray = b_occ & attacks::ray_pass_bb(sl, sq);
            if (xray.any()) {
                const Square xsq = xray.lsb();
                if (other_sq == Square::None || !attacks::between_bb(sl, xsq).test(other_sq)) {
                    const int x_p = compact_nonking_piece(get_piece(xsq));
                    if (x_p >= 0 && (sl_pt == 4 || (x_p % 5) != 4)) {
                        if constexpr (IsAdd) df.add_rem_threat(sl_p, sl, x_p, xsq);
                        else                 df.add_add_threat(sl_p, sl, x_p, xsq);
                    }
                }
            }
        }

        const Bitboard r_occ = r_att & cur_occ;
        Bitboard orth_sl = r_occ & (cur_r | cur_q);
        while (orth_sl.any()) {
            const Square sl = orth_sl.pop_lsb();
            const int sl_p  = compact_nonking_piece(get_piece(sl));
            const int sl_pt = sl_p % 5;
            if (p_abs >= 0 && (sl_pt == 4 || p_pt != 4)) {
                if constexpr (IsAdd) df.add_add_threat(sl_p, sl, p_abs, sq);
                else                 df.add_rem_threat(sl_p, sl, p_abs, sq);
            }
            const Bitboard xray = r_occ & attacks::ray_pass_bb(sl, sq);
            if (xray.any()) {
                const Square xsq = xray.lsb();
                if (other_sq == Square::None || !attacks::between_bb(sl, xsq).test(other_sq)) {
                    const int x_p = compact_nonking_piece(get_piece(xsq));
                    if (x_p >= 0 && (sl_pt == 4 || (x_p % 5) != 4)) {
                        if constexpr (IsAdd) df.add_rem_threat(sl_p, sl, x_p, xsq);
                        else                 df.add_add_threat(sl_p, sl, x_p, xsq);
                    }
                }
            }
        }
    };

    // Fast path 1: Quiet move (including quiet promotions): 1 removed, 1 added, distinct squares -> 4 PEXT calls, zero cancelled X-rays
    if (df.num_removed == 1 && df.num_added == 1 && df.removed[0].sq != df.added[0].sq) {
        const Piece  rem_p  = df.removed[0].piece;
        const Square rem_sq = df.removed[0].sq;
        const Piece  add_p  = df.added[0].piece;
        const Square add_sq = df.added[0].sq;

        auto get_after = [&](Square s) noexcept -> Piece { return pos_after.piece_on(s); };
        apply_single.template operator()<false>(rem_p, rem_sq, add_sq, get_after);
        cur_occ.clear(rem_sq);
        toggle_bb(rem_p, rem_sq);
        apply_single.template operator()<true>(add_p, add_sq, rem_sq, get_after);
        return;
    }

    // Fast path 2: Normal capture (including capture promotions): rem[0]=moved@from, rem[1]=victim@to, add[0]=added@to -> 4 PEXT calls
    if (df.num_removed == 2 && df.num_added == 1 && df.removed[1].sq == df.added[0].sq) {
        const Piece  moved_p  = df.removed[0].piece;
        const Square from_sq  = df.removed[0].sq;
        const Piece  victim_p = df.removed[1].piece;
        const Piece  added_p  = df.added[0].piece;
        const Square to_sq    = df.added[0].sq;

        // Step 1: Remove moved piece from `from_sq` (at this moment `to_sq` still holds `victim_p`)
        auto get_step1 = [&](Square s) noexcept -> Piece {
            return (s == to_sq) ? victim_p : pos_after.piece_on(s);
        };
        apply_single.template operator()<false>(moved_p, from_sq, Square::None, get_step1);
        cur_occ.clear(from_sq);
        toggle_bb(moved_p, from_sq);

        // Step 2: Replace `victim_p` -> `added_p` at `to_sq` (occupancy at `to_sq` is unchanged, so X-rays do not change!)
        const int vic_abs = compact_nonking_piece(victim_p);
        const int vic_pt  = (vic_abs >= 0) ? (vic_abs % 5) : -1;
        const int add_abs = compact_nonking_piece(added_p);
        const int add_pt  = (add_abs >= 0) ? (add_abs % 5) : -1;

        const Bitboard b_att = attacks::bishop_attacks(to_sq, cur_occ);
        const Bitboard r_att = attacks::rook_attacks(to_sq, cur_occ);

        // Remove victim's outgoing threats (cur_* bitboards exclude to_sq's own bit automatically since attacks exclude to_sq)
        if (vic_abs >= 0) {
            Bitboard out_att(0ULL);
            switch (vic_pt) {
                case 0: out_att = attacks::pawn_attacks(vic_abs < 5 ? Color::White : Color::Black, to_sq); break;
                case 1: out_att = attacks::knight_attacks(to_sq); break;
                case 2: out_att = b_att; break;
                case 3: out_att = r_att; break;
                case 4: out_att = b_att | r_att; break;
                default: break;
            }
            const Bitboard tgts = valid_targets_mask(vic_pt, cur_wp | cur_bp, cur_n, cur_b, cur_r, cur_q);
            Bitboard hits = out_att & tgts;
            while (hits.any()) {
                const Square dst = hits.pop_lsb();
                df.add_rem_threat(vic_abs, to_sq, compact_nonking_piece(pos_after.piece_on(dst)), dst);
            }
        }
        // Add capturer's outgoing threats
        if (add_abs >= 0) {
            Bitboard out_att(0ULL);
            switch (add_pt) {
                case 0: out_att = attacks::pawn_attacks(add_abs < 5 ? Color::White : Color::Black, to_sq); break;
                case 1: out_att = attacks::knight_attacks(to_sq); break;
                case 2: out_att = b_att; break;
                case 3: out_att = r_att; break;
                case 4: out_att = b_att | r_att; break;
                default: break;
            }
            const Bitboard tgts = valid_targets_mask(add_pt, cur_wp | cur_bp, cur_n, cur_b, cur_r, cur_q);
            Bitboard hits = out_att & tgts;
            while (hits.any()) {
                const Square dst = hits.pop_lsb();
                df.add_add_threat(add_abs, to_sq, compact_nonking_piece(pos_after.piece_on(dst)), dst);
            }
        }

        // Incoming threats to to_sq: swap target from victim_p -> added_p
        const bool vic_pawn_tgt = (vic_pt == 1 || vic_pt == 3);
        const bool add_pawn_tgt = (add_pt == 1 || add_pt == 3);
        if (vic_pawn_tgt || add_pawn_tgt) {
            Bitboard wp = attacks::pawn_attacks(Color::Black, to_sq) & cur_wp;
            while (wp.any()) {
                const Square from = wp.pop_lsb();
                if (vic_pawn_tgt) df.add_rem_threat(0, from, vic_abs, to_sq);
                if (add_pawn_tgt) df.add_add_threat(0, from, add_abs, to_sq);
            }
            Bitboard bp = attacks::pawn_attacks(Color::White, to_sq) & cur_bp;
            while (bp.any()) {
                const Square from = bp.pop_lsb();
                if (vic_pawn_tgt) df.add_rem_threat(5, from, vic_abs, to_sq);
                if (add_pawn_tgt) df.add_add_threat(5, from, add_abs, to_sq);
            }
        }
        if (vic_abs >= 0 || add_abs >= 0) {
            Bitboard kn = attacks::knight_attacks(to_sq) & cur_n;
            while (kn.any()) {
                const Square from = kn.pop_lsb();
                const int att_p = compact_nonking_piece(pos_after.piece_on(from));
                if (vic_abs >= 0) df.add_rem_threat(att_p, from, vic_abs, to_sq);
                if (add_abs >= 0) df.add_add_threat(att_p, from, add_abs, to_sq);
            }
            Bitboard diag_sl = b_att & (cur_b | cur_q);
            while (diag_sl.any()) {
                const Square sl = diag_sl.pop_lsb();
                const int sl_p  = compact_nonking_piece(pos_after.piece_on(sl));
                const int sl_pt = sl_p % 5;
                if (vic_abs >= 0 && (sl_pt == 4 || vic_pt != 4)) df.add_rem_threat(sl_p, sl, vic_abs, to_sq);
                if (add_abs >= 0 && (sl_pt == 4 || add_pt != 4)) df.add_add_threat(sl_p, sl, add_abs, to_sq);
            }
            Bitboard orth_sl = r_att & (cur_r | cur_q);
            while (orth_sl.any()) {
                const Square sl = orth_sl.pop_lsb();
                const int sl_p  = compact_nonking_piece(pos_after.piece_on(sl));
                const int sl_pt = sl_p % 5;
                if (vic_abs >= 0 && (sl_pt == 4 || vic_pt != 4)) df.add_rem_threat(sl_p, sl, vic_abs, to_sq);
                if (add_abs >= 0 && (sl_pt == 4 || add_pt != 4)) df.add_add_threat(sl_p, sl, add_abs, to_sq);
            }
        }
        return;
    }

    // General path: En passant, standard castling, and Chess960 castling (including stay/swap squares)
    std::array<Piece, 64> board{};
    for (uint8_t s = 0; s < 64U; ++s) {
        board[s] = pos_after.piece_on(static_cast<Square>(s));
    }
    for (uint8_t a = 0; a < df.num_added; ++a) {
        board[sq_index(df.added[a].sq)] = Piece::None;
    }
    for (uint8_t r = 0; r < df.num_removed; ++r) {
        board[sq_index(df.removed[r].sq)] = df.removed[r].piece;
    }

    auto get_board = [&](Square s) noexcept -> Piece { return board[sq_index(s)]; };

    for (uint8_t r = 0; r < df.num_removed; ++r) {
        const Piece  p  = df.removed[r].piece;
        const Square sq = df.removed[r].sq;
        apply_single.template operator()<false>(p, sq, Square::None, get_board);
        cur_occ.clear(sq);
        toggle_bb(p, sq);
        board[sq_index(sq)] = Piece::None;
    }
    for (uint8_t a = 0; a < df.num_added; ++a) {
        const Piece  p  = df.added[a].piece;
        const Square sq = df.added[a].sq;
        apply_single.template operator()<true>(p, sq, Square::None, get_board);
        cur_occ.set(sq);
        toggle_bb(p, sq);
        board[sq_index(sq)] = p;
    }
}

// Extract PSQ-only DirtyFeatures in-place (zero-copy)
inline void extract_psq_dirty_into(
    DirtyFeatures& df,
    Color mover_color,
    Piece moved_piece_before,
    Move m,
    const StateInfo& st) noexcept
{
    df.reset_psq();
    const Square from = m.from_sq();
    const Square to   = m.to_sq();

    if (m.is_castling()) {
        const bool kingside = (m.flags() == MoveFlag::KingCastle);
        const Square k_to   = (mover_color == Color::White)
            ? (kingside ? Square::g1 : Square::c1)
            : (kingside ? Square::g8 : Square::c8);
        const Square r_to   = (mover_color == Color::White)
            ? (kingside ? Square::f1 : Square::d1)
            : (kingside ? Square::f8 : Square::d8);
        const Piece king = make_piece(mover_color, PieceType::King);
        const Piece rook = make_piece(mover_color, PieceType::Rook);
        df.add_removed(king, from);
        df.add_removed(rook, to);
        df.add_added(king, k_to);
        df.add_added(rook, r_to);
        if (mover_color == Color::White) df.white_king_moved = true;
        else                             df.black_king_moved = true;
        return;
    }

    if (moved_piece_before == Piece::WhiteKing) df.white_king_moved = true;
    if (moved_piece_before == Piece::BlackKing) df.black_king_moved = true;

    df.add_removed(moved_piece_before, from);

    if (m.is_en_passant()) {
        const Square cap_sq = (mover_color == Color::White)
            ? static_cast<Square>(sq_index(to) - 8U)
            : static_cast<Square>(sq_index(to) + 8U);
        df.add_removed(make_piece(~mover_color, PieceType::Pawn), cap_sq);
        df.add_added(moved_piece_before, to);
        return;
    }

    if (st.captured_piece != Piece::None) {
        df.add_removed(st.captured_piece, to);
    }

    if (m.is_promotion()) {
        df.add_added(make_piece(mover_color, m.promotion_type()), to);
    } else {
        df.add_added(moved_piece_before, to);
    }
}

inline void extract_dirty_features_into(
    DirtyFeatures& df,
    const Position& pos_after_move,
    Color mover_color,
    Piece moved_piece_before,
    Move m,
    const StateInfo& st) noexcept
{
    extract_psq_dirty_into(df, mover_color, moved_piece_before, m, st);
    populate_threat_deltas(pos_after_move, df);
}

[[nodiscard]] constexpr DirtyFeatures extract_dirty_features(
    Color mover_color,
    Piece moved_piece_before,
    Move m,
    const StateInfo& st) noexcept
{
    DirtyFeatures df{};
    extract_psq_dirty_into(df, mover_color, moved_piece_before, m, st);
    return df;
}

[[nodiscard]] inline DirtyFeatures extract_dirty_features(
    const Position& pos_after_move,
    Color mover_color,
    Piece moved_piece_before,
    Move m,
    const StateInfo& st) noexcept
{
    DirtyFeatures df{};
    extract_dirty_features_into(df, pos_after_move, mover_color, moved_piece_before, m, st);
    return df;
}

// Extract all active global FT indices ([0..22527] PSQ + [22528..82335] FullThreats + [82336..86895] PP_3Wide)
inline void extract_active_features(const Position& pos, Color perspective, std::vector<int>& out) {
    out.clear();
    const Bitboard king_bb = pos.pieces(perspective, PieceType::King);
    if (king_bb.empty()) return;
    const Square ksq = king_bb.lsb();
    const int bucket = bullet_king_bucket(perspective, ksq);

    // 1. PSQ [0..22527]
    for (Square sq : pos.occupancy()) {
        const Piece p = pos.piece_on(sq);
        const int idx = bullet_feature_index(perspective, ksq, bucket, p, sq);
        if (idx >= 0) out.push_back(idx);
    }

    // 2. FullThreats [22528..82335]
    const Bitboard occ = pos.occupancy();
    const Bitboard wp = pos.pieces(Color::White, PieceType::Pawn);
    const Bitboard bp = pos.pieces(Color::Black, PieceType::Pawn);
    const Bitboard p_all = wp | bp;
    const Bitboard n_all = pos.pieces(Color::White, PieceType::Knight) | pos.pieces(Color::Black, PieceType::Knight);
    const Bitboard b_all = pos.pieces(Color::White, PieceType::Bishop) | pos.pieces(Color::Black, PieceType::Bishop);
    const Bitboard r_all = pos.pieces(Color::White, PieceType::Rook)   | pos.pieces(Color::Black, PieceType::Rook);
    const Bitboard q_all = pos.pieces(Color::White, PieceType::Queen)  | pos.pieces(Color::Black, PieceType::Queen);

    for (int c = 0; c < 2; ++c) {
        const Color col = static_cast<Color>(c);
        for (int pt = 0; pt < 5; ++pt) {
            Bitboard bb = pos.pieces(col, static_cast<PieceType>(pt));
            if (bb.empty()) continue;
            const int att_p = c * 5 + pt;
            const Bitboard tgts = valid_targets_mask(pt, p_all, n_all, b_all, r_all, q_all);
            while (bb.any()) {
                const Square from = bb.pop_lsb();
                Bitboard hits = piece_attacks_pt(att_p, from, occ) & tgts;
                while (hits.any()) {
                    const Square to = hits.pop_lsb();
                    const int tgt_p = compact_nonking_piece(pos.piece_on(to));
                    const uint32_t t_idx = full_threat_index(perspective, ksq, att_p, from, tgt_p, to);
                    if (t_idx < kThreatInputDims) {
                        out.push_back(static_cast<int>(kPsqInputDims + t_idx));
                    }
                }
            }
        }
    }

    // 3. PP_3Wide [82336..86895]
    {
        Bitboard bb = wp;
        while (bb.any()) {
            const Square from = bb.pop_lsb();
            const Bitboard band(kFullThreats.pawn_pair_bb[sq_index(from)]);
            for (Bitboard ww = band & bb; ww.any();) {
                const Square to = ww.pop_lsb();
                out.push_back(static_cast<int>(kPsqInputDims + pp_3wide_aux_index(perspective, ksq, Color::White, from, Color::White, to)));
            }
            for (Bitboard wb = band & bp; wb.any();) {
                const Square to = wb.pop_lsb();
                out.push_back(static_cast<int>(kPsqInputDims + pp_3wide_aux_index(perspective, ksq, Color::White, from, Color::Black, to)));
            }
        }
        bb = bp;
        while (bb.any()) {
            const Square from = bb.pop_lsb();
            const Bitboard band(kFullThreats.pawn_pair_bb[sq_index(from)]);
            for (Bitboard bbk = band & bb; bbk.any();) {
                const Square to = bbk.pop_lsb();
                out.push_back(static_cast<int>(kPsqInputDims + pp_3wide_aux_index(perspective, ksq, Color::Black, from, Color::Black, to)));
            }
        }
    }
}

// 3. Full Network Parameters (Mixed-Precision Residual Deep Layout)

struct alignas(64) NetworkParameters {
    // 1. PSQ FT weights: int16_t[22528 * 1024] (46,137,344 B)
    alignas(64) std::array<int16_t, kPsqInputDims * kFtHalfDims> psq_ft_weights{};
    // 2. Aux FT weights (FullThreats || PP_3Wide): int8_t[64368 * 1024] (65,912,832 B)
    alignas(64) std::array<int8_t, kAuxInputDims * kFtHalfDims> aux_ft_weights{};
    // 3. Shared FT biases: int16_t[1024] (2,048 B)
    alignas(64) std::array<int16_t, kFtHalfDims> ft_biases{};

    // 4. Input-level linear PSQT: [feat][bucket] (86,896 x 8 x int16, Q_PSQT=1024)
    alignas(64) std::array<std::array<int16_t, kNumOutputBuckets>, kFtInputDims> psqt_weights{};

    // 5. DeepHead L1: [bucket][32][1024] (raw int8) + load-time packed [bucket][256][32][4] for NNZ SIMD
    alignas(64) std::array<std::array<std::array<int8_t, kL1In>, kL2Size>, kNumOutputBuckets> l1_weights_raw{};
    alignas(64) std::array<std::array<std::array<int8_t, kL2Size * 4>, kL1Blocks4>, kNumOutputBuckets> l1_weights_packed{};
    alignas(64) std::array<std::array<float, kL2Size>, kNumOutputBuckets> l1_biases{};

    // 6. DeepHead L2: [bucket][32][64] (raw float32) + contiguous paired [bucket][32][64] ({wc[32], ws[32]}) for 4-YMM FMA
    alignas(64) std::array<std::array<std::array<float, kL2ActSize>, kL3Size>, kNumOutputBuckets> l2_weights{};
    alignas(64) std::array<std::array<std::array<float, kL2ActSize>, kL2Size>, kNumOutputBuckets> l2_weights_packed{};
    alignas(64) std::array<std::array<float, kL3Size>, kNumOutputBuckets> l2_biases{};

    // 7. DeepHead L3: [bucket][32] (float32) + [bucket] (float32)
    alignas(64) std::array<std::array<float, kL3Size>, kNumOutputBuckets> l3_weights{};
    alignas(64) std::array<float, kNumOutputBuckets>                      l3_biases{};

    // Involution permutation within each 32-element block: swaps [8..15] <-> [16..23]
    // so AVX2 _mm256_packus_epi16 yields linear [0..31] order without cross-lane vpermq.
    template <typename T>
    static void permute_ft_packus_avx2(T* data, size_t total_elems) noexcept {
        for (size_t base = 0; base < total_elems; base += 32U) {
            for (size_t k = 0; k < 8U; ++k) {
                std::swap(data[base + 8U + k], data[base + 16U + k]);
            }
        }
    }

    void repack_for_simd() noexcept {
#if defined(__AVX2__)
        permute_ft_packus_avx2(psq_ft_weights.data(), psq_ft_weights.size());
        permute_ft_packus_avx2(aux_ft_weights.data(), aux_ft_weights.size());
        permute_ft_packus_avx2(ft_biases.data(),      ft_biases.size());
#endif
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            for (size_t blk = 0; blk < kL1Blocks4; ++blk) {
                int8_t* dst = l1_weights_packed[b][blk].data();
                const size_t in_base = blk * 4U;
                for (size_t o = 0; o < kL2Size; ++o) {
                    const int8_t* src = &l1_weights_raw[b][o][in_base];
                    dst[o * 4U + 0U] = src[0];
                    dst[o * 4U + 1U] = src[1];
                    dst[o * 4U + 2U] = src[2];
                    dst[o * 4U + 3U] = src[3];
                }
            }
            for (size_t i = 0; i < kL2Size; ++i) {
                for (size_t o = 0; o < kL3Size; ++o) {
                    l2_weights_packed[b][i][o]            = l2_weights[b][o][i];
                    l2_weights_packed[b][i][kL3Size + o]  = l2_weights[b][o][kL2Size + i];
                }
            }
        }
    }
};

// 3.5 Endgame Scale Factor System
[[nodiscard]] inline int calculate_endgame_scale_factor(const Position& pos) noexcept {
    const Bitboard w_pawns   = pos.pieces(Color::White, PieceType::Pawn);
    const Bitboard b_pawns   = pos.pieces(Color::Black, PieceType::Pawn);
    const Bitboard w_knights = pos.pieces(Color::White, PieceType::Knight);
    const Bitboard b_knights = pos.pieces(Color::Black, PieceType::Knight);
    const Bitboard w_rooks   = pos.pieces(Color::White, PieceType::Rook);
    const Bitboard b_rooks   = pos.pieces(Color::Black, PieceType::Rook);
    const Bitboard w_queens  = pos.pieces(Color::White, PieceType::Queen);
    const Bitboard b_queens  = pos.pieces(Color::Black, PieceType::Queen);

    if (((w_queens | b_queens).any() && (w_rooks | b_rooks).any()) ||
        ((w_pawns | b_pawns).any() && (w_knights | b_knights).any() && (w_rooks | b_rooks | w_queens | b_queens).any()))
    {
        return 64;
    }

    const Bitboard w_bishops = pos.pieces(Color::White, PieceType::Bishop);
    const Bitboard b_bishops = pos.pieces(Color::Black, PieceType::Bishop);
    const Bitboard all_pawns = w_pawns | b_pawns;
    const Bitboard all_bishops = w_bishops | b_bishops;

    // Fast exit for common non-scaling endgames: >=2 pawns without bishops (e.g. KRP vs KR, KQP vs KQ, KNP vs KN)
    // or >=2 pawns with knights present (no OCB/wrong-bishop/KRP-KR scaling applies)
    if (all_pawns.any() && (all_pawns.raw() & (all_pawns.raw() - 1ULL)) != 0ULL) {
        if (all_bishops.empty() || (w_knights | b_knights).any()) {
            return 64;
        }
    }

    const int w_p_count = w_pawns.popcount();
    const int b_p_count = b_pawns.popcount();
    const int total_pawns = w_p_count + b_p_count;

    if (total_pawns == 0 && w_queens.empty() && b_queens.empty()) {
        const int w_minors = w_knights.popcount() + w_bishops.popcount();
        const int b_minors = b_knights.popcount() + b_bishops.popcount();

        if (w_rooks.empty() && b_rooks.empty()) {
            constexpr uint64_t kDarkSquares = 0xAA55AA55AA55AA55ULL;
            auto has_opp_bishops = [](Bitboard bb) noexcept -> bool {
                return (bb.raw() & kDarkSquares) != 0ULL && (bb.raw() & ~kDarkSquares) != 0ULL;
            };

            if (w_minors <= 1 && b_minors <= 1) return 0;

            if ((w_knights.empty() && b_minors == 0 && !has_opp_bishops(w_bishops)) ||
                (b_knights.empty() && w_minors == 0 && !has_opp_bishops(b_bishops)))
            {
                return 0;
            }

            if ((w_knights.popcount() == 2 && w_bishops.empty() && b_minors == 0) ||
                (b_knights.popcount() == 2 && b_bishops.empty() && w_minors == 0))
            {
                return 0;
            }

            if ((w_knights.popcount() == 2 && w_bishops.empty() && b_minors == 1) ||
                (b_knights.popcount() == 2 && b_bishops.empty() && w_minors == 1))
            {
                return 4;
            }

            if ((w_minors == 2 && b_minors == 1) || (b_minors == 2 && w_minors == 1)) {
                const bool w_kbb_vs_kn = (w_bishops.popcount() == 2 && has_opp_bishops(w_bishops) && b_knights.popcount() == 1);
                const bool b_kbb_vs_kn = (b_bishops.popcount() == 2 && has_opp_bishops(b_bishops) && w_knights.popcount() == 1);
                if (!w_kbb_vs_kn && !b_kbb_vs_kn) {
                    return 8;
                }
            }
        }

        if (w_rooks.popcount() == 1 && b_rooks.empty() && w_minors == 0 && b_minors == 1) {
            return b_bishops.any() ? 6 : 10;
        }
        if (b_rooks.popcount() == 1 && w_rooks.empty() && b_minors == 0 && w_minors == 1) {
            return w_bishops.any() ? 6 : 10;
        }

        if (w_rooks.popcount() == 1 && b_rooks.popcount() == 1) {
            if ((w_minors == 1 && b_minors == 0) || (b_minors == 1 && w_minors == 0)) {
                return 16;
            }
        }
    }

    if (total_pawns == 1 && w_queens.empty() && b_queens.empty() && w_rooks.empty() && b_rooks.empty()) {
        const int w_minors = w_knights.popcount() + w_bishops.popcount();
        const int b_minors = b_knights.popcount() + b_bishops.popcount();
        if ((w_minors == 1 && b_minors == 0 && w_p_count == 0 && b_p_count == 1) ||
            (b_minors == 1 && w_minors == 0 && b_p_count == 0 && w_p_count == 1))
        {
            return 8;
        }
    }

    if (total_pawns > 0 && (w_knights | b_knights | w_rooks | b_rooks | w_queens | b_queens).empty() &&
        all_bishops.popcount() == 1)
    {
        auto check_wrong_bishop = [&](Color superior, Color inferior) -> bool {
            if (pos.pieces(inferior, PieceType::Pawn).any() ||
                pos.pieces(superior, PieceType::Bishop).empty())
            {
                return false;
            }

            const Bitboard sup_pawns = pos.pieces(superior, PieceType::Pawn);
            if (sup_pawns.empty()) return false;

            constexpr Bitboard a_file_bb(0x0101010101010101ULL);
            constexpr Bitboard h_file_bb(0x8080808080808080ULL);

            const bool all_a = (sup_pawns & ~a_file_bb).empty();
            const bool all_h = (sup_pawns & ~h_file_bb).empty();
            if (!all_a && !all_h) return false;

            const Square queening_sq = all_a
                ? (superior == Color::White ? Square::a8 : Square::a1)
                : (superior == Color::White ? Square::h8 : Square::h1);

            const Square bishop_sq = pos.pieces(superior, PieceType::Bishop).lsb();
            const bool b_dark = ((file_of(bishop_sq) + rank_of(bishop_sq)) & 1) == 0;
            const bool q_dark = ((file_of(queening_sq) + rank_of(queening_sq)) & 1) == 0;

            if (b_dark == q_dark) return false;

            const Square inf_ksq = pos.pieces(inferior, PieceType::King).lsb();
            const int king_dist = std::max(
                std::abs(static_cast<int>(file_of(inf_ksq)) - static_cast<int>(file_of(queening_sq))),
                std::abs(static_cast<int>(rank_of(inf_ksq)) - static_cast<int>(rank_of(queening_sq))));

            return (king_dist <= 2);
        };

        if (w_bishops.any() ? check_wrong_bishop(Color::White, Color::Black)
                            : check_wrong_bishop(Color::Black, Color::White))
        {
            return 0;
        }
    }

    if (w_knights.empty() && b_knights.empty() &&
        w_rooks.empty() && b_rooks.empty() &&
        w_queens.empty() && b_queens.empty() &&
        w_bishops.popcount() == 1 && b_bishops.popcount() == 1)
    {
        const Square w_bsq = w_bishops.lsb();
        const Square b_bsq = b_bishops.lsb();
        const bool w_dark = ((file_of(w_bsq) + rank_of(w_bsq)) & 1) == 0;
        const bool b_dark = ((file_of(b_bsq) + rank_of(b_bsq)) & 1) == 0;

        if (w_dark != b_dark) {
            const bool has_advanced_pawns =
                ((w_pawns & Bitboard(0x00FFFF0000000000ULL)).any() ||
                    (b_pawns & Bitboard(0x0000000000FFFF00ULL)).any());
            if (has_advanced_pawns) return 64;

            const int pawn_diff = std::abs(w_p_count - b_p_count);
            const Square w_ksq = pos.pieces(Color::White, PieceType::King).lsb();
            const Square b_ksq = pos.pieces(Color::Black, PieceType::King).lsb();

            int locked_pairs = 0;
            for (Square s : b_pawns) {
                const Square blocker = static_cast<Square>(sq_index(s) - 8U);
                if (sq_index(blocker) < 64U && w_pawns.test(blocker)) ++locked_pairs;
            }

            bool adv_pawn_blockaded = false;
            if (b_pawns.test(Square::g2) && w_ksq == Square::g1) adv_pawn_blockaded = true;
            if (b_pawns.test(Square::h2) && w_ksq == Square::h1) adv_pawn_blockaded = true;
            if (b_pawns.test(Square::a2) && w_ksq == Square::a1) adv_pawn_blockaded = true;
            if (b_pawns.test(Square::b2) && w_ksq == Square::b1) adv_pawn_blockaded = true;
            if (w_pawns.test(Square::g7) && b_ksq == Square::g8) adv_pawn_blockaded = true;
            if (w_pawns.test(Square::h7) && b_ksq == Square::h8) adv_pawn_blockaded = true;
            if (w_pawns.test(Square::a7) && b_ksq == Square::a8) adv_pawn_blockaded = true;
            if (w_pawns.test(Square::b7) && b_ksq == Square::b8) adv_pawn_blockaded = true;

            if (pawn_diff == 0) {
                if (locked_pairs >= 1 || adv_pawn_blockaded) return 0;
                if (total_pawns <= 4) return 2;
                return 8;
            }
            if (pawn_diff == 1) {
                if (locked_pairs >= 2) return 0;
                if (locked_pairs >= 1 && adv_pawn_blockaded) return 0;
                if (locked_pairs >= 1) return 8;
                return 16;
            }
            if (pawn_diff == 2) {
                if (locked_pairs >= 3) return 0;
                if (locked_pairs >= 2) return 8;
                return 24;
            }
            return 40;
        }
    }

    if (w_knights.empty() && b_knights.empty() &&
        w_bishops.popcount() == 1 && b_bishops.popcount() == 1)
    {
        const Square w_bsq = w_bishops.lsb();
        const Square b_bsq = b_bishops.lsb();
        const bool w_dark = ((file_of(w_bsq) + rank_of(w_bsq)) & 1) == 0;
        const bool b_dark = ((file_of(b_bsq) + rank_of(b_bsq)) & 1) == 0;

        if (w_dark != b_dark) {
            if (w_queens.empty() && b_queens.empty() && w_rooks.popcount() == 1 && b_rooks.popcount() == 1) {
                const int pawn_diff = std::abs(w_p_count - b_p_count);
                if (pawn_diff <= 1) return 36;
                if (pawn_diff == 2) return 48;
            }
            if (w_rooks.empty() && b_rooks.empty() && w_queens.popcount() == 1 && b_queens.popcount() == 1) {
                const int pawn_diff = std::abs(w_p_count - b_p_count);
                if (pawn_diff <= 1) return 40;
            }
        }
    }

    if (total_pawns == 1 &&
        w_queens.empty() && b_queens.empty() &&
        w_knights.empty() && b_knights.empty() &&
        all_bishops.empty() &&
        w_rooks.popcount() == 1 && b_rooks.popcount() == 1)
    {
        auto check_krpkr = [&](Color superior, Color inferior) -> int {
            if (pos.pieces(inferior, PieceType::Pawn).any() ||
                pos.pieces(superior, PieceType::Pawn).popcount() != 1)
            {
                return 64;
            }

            const Square pawn_sq = pos.pieces(superior, PieceType::Pawn).lsb();
            const Square inf_ksq = pos.pieces(inferior, PieceType::King).lsb();
            const uint8_t p_file = file_of(pawn_sq);
            const uint8_t k_file = file_of(inf_ksq);

            if (p_file == 0U || p_file == 7U) {
                const Square q_sq = (p_file == 0U)
                    ? (superior == Color::White ? Square::a8 : Square::a1)
                    : (superior == Color::White ? Square::h8 : Square::h1);
                const int k_dist = std::max(
                    std::abs(static_cast<int>(file_of(inf_ksq)) - static_cast<int>(file_of(q_sq))),
                    std::abs(static_cast<int>(rank_of(inf_ksq)) - static_cast<int>(rank_of(q_sq))));
                if (k_dist <= 2) return 8;
            }

            if (p_file == k_file) {
                const uint8_t p_rank = rank_of(pawn_sq);
                const uint8_t k_rank = rank_of(inf_ksq);
                const bool king_in_front = (superior == Color::White) ? (k_rank > p_rank) : (k_rank < p_rank);
                if (king_in_front) return 16;
            }

            return 64;
        };

        const int s_w = check_krpkr(Color::White, Color::Black);
        if (s_w < 64) return s_w;
        const int s_b = check_krpkr(Color::Black, Color::White);
        if (s_b < 64) return s_b;
    }

    return 64;
}

// 3.8 Finny Table (32-bucket per-thread PSQ-only incremental refresh cache)

[[nodiscard]] inline Bitboard get_changed_pieces(
    const std::array<Piece, 64>& old_pieces,
    const std::array<Piece, 64>& new_pieces) noexcept
{
    static_assert(sizeof(Piece) == 1, "Piece must be 1 byte for SIMD board diff");
#if defined(__AVX2__)
    const __m256i o0 = _mm256_loadu_si256(reinterpret_cast<const __m256i*>(old_pieces.data()));
    const __m256i n0 = _mm256_loadu_si256(reinterpret_cast<const __m256i*>(new_pieces.data()));
    const __m256i o1 = _mm256_loadu_si256(reinterpret_cast<const __m256i*>(old_pieces.data() + 32));
    const __m256i n1 = _mm256_loadu_si256(reinterpret_cast<const __m256i*>(new_pieces.data() + 32));
    const uint64_t m0 = static_cast<uint32_t>(_mm256_movemask_epi8(_mm256_cmpeq_epi8(o0, n0)));
    const uint64_t m1 = static_cast<uint32_t>(_mm256_movemask_epi8(_mm256_cmpeq_epi8(o1, n1)));
    return Bitboard(~(m0 | (m1 << 32U)));
#elif defined(__SSE2__)
    uint64_t same = 0ULL;
    for (int i = 0; i < 64; i += 16) {
        const __m128i ov = _mm_loadu_si128(reinterpret_cast<const __m128i*>(old_pieces.data() + i));
        const __m128i nv = _mm_loadu_si128(reinterpret_cast<const __m128i*>(new_pieces.data() + i));
        same |= static_cast<uint64_t>(static_cast<uint32_t>(_mm_movemask_epi8(_mm_cmpeq_epi8(ov, nv)))) << i;
    }
    return Bitboard(~same);
#else
    uint64_t changed = 0ULL;
    for (int i = 0; i < 64; ++i) {
        changed |= static_cast<uint64_t>(old_pieces[static_cast<size_t>(i)] != new_pieces[static_cast<size_t>(i)]) << i;
    }
    return Bitboard(changed);
#endif
}

struct alignas(64) FinnyEntry {
    alignas(64) std::array<int16_t, kFtHalfDims>       acc{};
    alignas(32) std::array<int32_t, kNumOutputBuckets> psqt{};
    alignas(32) std::array<Piece, 64>                  pieces{};
    Bitboard                                           piece_bb{};
    bool                                               valid = false;
};

struct FinnyTable {
    std::array<std::array<std::array<FinnyEntry, kNumInputBuckets>, 2>, 2> entries{};
    uint64_t network_id = 0ULL;

    void clear() noexcept {
        for (auto& side : entries)
            for (auto& flip : side)
                for (auto& e : flip)
                    e.valid = false;
    }
};

// 4. Evaluator Core Class

class Evaluator {
public:
    Evaluator() : params_(std::make_unique<NetworkParameters>()) {
        init_deterministic_test_weights();
    }

    void init_deterministic_test_weights() noexcept {
        uint64_t rng = 0x3C203E726A448AFAULL;
        auto next_val = [&]() noexcept -> uint64_t {
            rng ^= rng >> 12U;
            rng ^= rng << 25U;
            rng ^= rng >> 27U;
            return rng * 2685821657736338717ULL;
        };

        for (size_t i = 0; i < kFtHalfDims; ++i) {
            params_->ft_biases[i] = static_cast<int16_t>((next_val() % 65ULL) - 32ULL);
        }

        constexpr int16_t kPlaneBase[11] = {12, 34, 36, 52, 96, -12, -34, -36, -52, -96, -18};
        for (size_t b = 0; b < kNumInputBuckets; ++b) {
            for (size_t pl = 0; pl < kPsqPlanes; ++pl) {
                const int base = kPlaneBase[pl];
                for (size_t sq = 0; sq < 64; ++sq) {
                    const size_t feat_idx = b * kPsqBucketDims + pl * 64 + sq;
                    int16_t* w_row = &params_->psq_ft_weights[feat_idx * kFtHalfDims];
                    const int center = 7 - (std::abs(static_cast<int>(sq & 7) - 3) + std::abs(static_cast<int>(sq >> 3) - 3));
                    for (size_t d = 0; d < kFtHalfDims; ++d) {
                        const int jitter = static_cast<int>(((feat_idx * 131 + d * 17) & 15)) - 7;
                        w_row[d] = static_cast<int16_t>(std::clamp(base + center + jitter, -127, 127));
                    }
                }
            }
        }

        for (size_t a = 0; a < kAuxInputDims; ++a) {
            int8_t* w_row = &params_->aux_ft_weights[a * kFtHalfDims];
            const int sign = (a < kThreatInputDims) ? 1 : -1;
            const int bonus = 4 + static_cast<int>(a & 7U);
            for (size_t d = 0; d < kFtHalfDims; ++d) {
                const int jitter = static_cast<int>((((a + 19) * 73 + d * 13) & 15)) - 7;
                w_row[d] = static_cast<int8_t>(std::clamp(sign * bonus + jitter, -63, 63));
            }
        }

        for (size_t f = 0; f < kFtInputDims; ++f) {
            for (size_t ob = 0; ob < kNumOutputBuckets; ++ob) {
                params_->psqt_weights[f][ob] = static_cast<int16_t>((next_val() % 41ULL) - 20ULL);
            }
        }

        for (size_t ob = 0; ob < kNumOutputBuckets; ++ob) {
            for (size_t o = 0; o < kL2Size; ++o) {
                for (size_t i = 0; i < kL1In; ++i) {
                    params_->l1_weights_raw[ob][o][i] = static_cast<int8_t>((next_val() % 31ULL) - 15ULL);
                }
                params_->l1_biases[ob][o] = static_cast<float>(static_cast<int>(next_val() % 41ULL) - 10) * 0.01f;
            }
            for (size_t o = 0; o < kL3Size; ++o) {
                for (size_t i = 0; i < kL2ActSize; ++i) {
                    params_->l2_weights[ob][o][i] = static_cast<float>(static_cast<int>(next_val() % 21ULL) - 10) * 0.02f;
                }
                params_->l2_biases[ob][o] = static_cast<float>(static_cast<int>(next_val() % 21ULL) - 5) * 0.01f;
            }
            for (size_t i = 0; i < kL3Size; ++i) {
                params_->l3_weights[ob][i] = static_cast<float>(static_cast<int>(next_val() % 21ULL) - 10) * 0.03f;
            }
            params_->l3_biases[ob] = static_cast<float>(static_cast<int>(next_val() % 21ULL) - 10) * 0.01f;
        }

        params_->repack_for_simd();
        ++network_id_;
    }

    [[nodiscard]] bool load_network_from_memory(const void* data, size_t size) {
        network_loaded_ = false;
        if (data == nullptr || (size != kRawFileSize && size != kPaddedFileSize)) {
            return false;
        }

        const auto* bytes = static_cast<const uint8_t*>(data);
        size_t offset = 0;
        auto read_bytes = [&](void* dst, size_t n) -> bool {
            if (offset + n > kRawFileSize) return false;
            std::memcpy(dst, bytes + offset, n);
            offset += n;
            return true;
        };

        if (!read_bytes(params_->psq_ft_weights.data(), params_->psq_ft_weights.size() * sizeof(int16_t))) return false;
        if (!read_bytes(params_->aux_ft_weights.data(), params_->aux_ft_weights.size() * sizeof(int8_t)))  return false;
        if (!read_bytes(params_->ft_biases.data(),      params_->ft_biases.size() * sizeof(int16_t)))      return false;
        if (!read_bytes(params_->psqt_weights.data(),   kFtInputDims * kNumOutputBuckets * sizeof(int16_t))) return false;

        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            for (size_t o = 0; o < kL2Size; ++o) {
                if (!read_bytes(params_->l1_weights_raw[b][o].data(), kL1In * sizeof(int8_t))) return false;
            }
        }
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            if (!read_bytes(params_->l1_biases[b].data(), kL2Size * sizeof(float))) return false;
        }
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            for (size_t o = 0; o < kL3Size; ++o) {
                if (!read_bytes(params_->l2_weights[b][o].data(), kL2ActSize * sizeof(float))) return false;
            }
        }
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            if (!read_bytes(params_->l2_biases[b].data(), kL3Size * sizeof(float))) return false;
        }
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            if (!read_bytes(params_->l3_weights[b].data(), kL3Size * sizeof(float))) return false;
        }
        if (!read_bytes(params_->l3_biases.data(), kNumOutputBuckets * sizeof(float))) return false;

        assert(offset == kRawFileSize);
        params_->repack_for_simd();
        ++network_id_;
        network_loaded_ = true;
        return true;
    }

    [[nodiscard]] bool load_embedded_network() {
#if !defined(_MSC_VER) && defined(SPARKFISH_EMBED_NNUE)
        const size_t emb_sz = static_cast<size_t>(::sparkfish_embedded_nnue_end - ::sparkfish_embedded_nnue_start);
        if (emb_sz > 0 && load_network_from_memory(::sparkfish_embedded_nnue_start, emb_sz)) {
            return true;
        }
#endif
#if defined(_WIN32)
        HMODULE h_mod = GetModuleHandleA(nullptr);
        HRSRC   h_res = FindResourceA(h_mod, MAKEINTRESOURCEA(101), RT_RCDATA);
        if (!h_res) return false;
        HGLOBAL h_data = LoadResource(h_mod, h_res);
        if (!h_data) return false;
        const void* ptr = LockResource(h_data);
        const DWORD sz = SizeofResource(h_mod, h_res);
        if (!ptr || sz == 0) return false;
        return load_network_from_memory(ptr, static_cast<size_t>(sz));
#else
        return false;
#endif
    }

    [[nodiscard]] bool load_network(const std::string& path) {
        std::ifstream ifs(path, std::ios::binary | std::ios::ate);
        if (!ifs) return false;
        const std::streamsize file_sz = ifs.tellg();
        if (file_sz != static_cast<std::streamsize>(kRawFileSize) &&
            file_sz != static_cast<std::streamsize>(kPaddedFileSize))
        {
            return false;
        }
        ifs.seekg(0, std::ios::beg);
        std::vector<uint8_t> buf(static_cast<size_t>(file_sz));
        if (!ifs.read(reinterpret_cast<char*>(buf.data()), file_sz)) return false;
        return load_network_from_memory(buf.data(), buf.size());
    }

    [[nodiscard]] bool save_network(const std::string& path) const {
        std::ofstream ofs(path, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
#if defined(__AVX2__)
        {
            std::array<int16_t, kFtHalfDims> row16{};
            for (size_t r = 0; r < kPsqInputDims; ++r) {
                std::memcpy(row16.data(), &params_->psq_ft_weights[r * kFtHalfDims], kFtHalfDims * sizeof(int16_t));
                NetworkParameters::permute_ft_packus_avx2(row16.data(), kFtHalfDims);
                ofs.write(reinterpret_cast<const char*>(row16.data()), static_cast<std::streamsize>(kFtHalfDims * sizeof(int16_t)));
            }
            std::array<int8_t, kFtHalfDims> row8{};
            for (size_t r = 0; r < kAuxInputDims; ++r) {
                std::memcpy(row8.data(), &params_->aux_ft_weights[r * kFtHalfDims], kFtHalfDims * sizeof(int8_t));
                NetworkParameters::permute_ft_packus_avx2(row8.data(), kFtHalfDims);
                ofs.write(reinterpret_cast<const char*>(row8.data()), static_cast<std::streamsize>(kFtHalfDims * sizeof(int8_t)));
            }
            row16 = params_->ft_biases;
            NetworkParameters::permute_ft_packus_avx2(row16.data(), kFtHalfDims);
            ofs.write(reinterpret_cast<const char*>(row16.data()), static_cast<std::streamsize>(kFtHalfDims * sizeof(int16_t)));
        }
#else
        ofs.write(reinterpret_cast<const char*>(params_->psq_ft_weights.data()), static_cast<std::streamsize>(params_->psq_ft_weights.size() * sizeof(int16_t)));
        ofs.write(reinterpret_cast<const char*>(params_->aux_ft_weights.data()), static_cast<std::streamsize>(params_->aux_ft_weights.size() * sizeof(int8_t)));
        ofs.write(reinterpret_cast<const char*>(params_->ft_biases.data()),      static_cast<std::streamsize>(params_->ft_biases.size() * sizeof(int16_t)));
#endif
        ofs.write(reinterpret_cast<const char*>(params_->psqt_weights.data()),   static_cast<std::streamsize>(kFtInputDims * kNumOutputBuckets * sizeof(int16_t)));
        for (size_t b = 0; b < kNumOutputBuckets; ++b)
            for (size_t o = 0; o < kL2Size; ++o)
                ofs.write(reinterpret_cast<const char*>(params_->l1_weights_raw[b][o].data()), static_cast<std::streamsize>(kL1In * sizeof(int8_t)));
        for (size_t b = 0; b < kNumOutputBuckets; ++b)
            ofs.write(reinterpret_cast<const char*>(params_->l1_biases[b].data()), static_cast<std::streamsize>(kL2Size * sizeof(float)));
        for (size_t b = 0; b < kNumOutputBuckets; ++b)
            for (size_t o = 0; o < kL3Size; ++o)
                ofs.write(reinterpret_cast<const char*>(params_->l2_weights[b][o].data()), static_cast<std::streamsize>(kL2ActSize * sizeof(float)));
        for (size_t b = 0; b < kNumOutputBuckets; ++b)
            ofs.write(reinterpret_cast<const char*>(params_->l2_biases[b].data()), static_cast<std::streamsize>(kL3Size * sizeof(float)));
        for (size_t b = 0; b < kNumOutputBuckets; ++b)
            ofs.write(reinterpret_cast<const char*>(params_->l3_weights[b].data()), static_cast<std::streamsize>(kL3Size * sizeof(float)));
        ofs.write(reinterpret_cast<const char*>(params_->l3_biases.data()), static_cast<std::streamsize>(kNumOutputBuckets * sizeof(float)));
        return ofs.good();
    }

    static inline void psqt_add_feat(std::array<int32_t, kNumOutputBuckets>& acc, const int16_t* w) noexcept {
#if defined(__AVX2__)
        __m256i v = _mm256_load_si256(reinterpret_cast<const __m256i*>(acc.data()));
        __m256i d = _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w)));
        _mm256_store_si256(reinterpret_cast<__m256i*>(acc.data()), _mm256_add_epi32(v, d));
#else
        for (size_t b = 0; b < kNumOutputBuckets; ++b) acc[b] += static_cast<int32_t>(w[b]);
#endif
    }

    static inline void psqt_sub_feat(std::array<int32_t, kNumOutputBuckets>& acc, const int16_t* w) noexcept {
#if defined(__AVX2__)
        __m256i v = _mm256_load_si256(reinterpret_cast<const __m256i*>(acc.data()));
        __m256i d = _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w)));
        _mm256_store_si256(reinterpret_cast<__m256i*>(acc.data()), _mm256_sub_epi32(v, d));
#else
        for (size_t b = 0; b < kNumOutputBuckets; ++b) acc[b] -= static_cast<int32_t>(w[b]);
#endif
    }

    // Collect active Aux (FullThreats + PP_3Wide) int8 row pointers and accumulate Aux PSQT for a perspective
    size_t collect_active_aux_rows(
        const Position& pos, Color perspective, Square ksq,
        const int8_t** out_rows, size_t max_rows,
        std::array<int32_t, kNumOutputBuckets>& psqt_aux) const noexcept
    {
        size_t count = 0;
        const uint8_t orient     = perspective_orient(perspective, ksq);
        const bool    swap_color = (perspective == Color::Black);
        const int8_t* aux_base   = params_->aux_ft_weights.data();
        const Bitboard occ = pos.occupancy();
        const Bitboard wp = pos.pieces(Color::White, PieceType::Pawn);
        const Bitboard bp = pos.pieces(Color::Black, PieceType::Pawn);
        const Bitboard p_all = wp | bp;
        const Bitboard n_all = pos.pieces(Color::White, PieceType::Knight) | pos.pieces(Color::Black, PieceType::Knight);
        const Bitboard b_all = pos.pieces(Color::White, PieceType::Bishop) | pos.pieces(Color::Black, PieceType::Bishop);
        const Bitboard r_all = pos.pieces(Color::White, PieceType::Rook)   | pos.pieces(Color::Black, PieceType::Rook);
        const Bitboard q_all = pos.pieces(Color::White, PieceType::Queen)  | pos.pieces(Color::Black, PieceType::Queen);

#if defined(__AVX2__)
        __m256i v_psqt = _mm256_setzero_si256();
        auto push_aux_idx = [&](uint32_t idx) noexcept {
            if (count < max_rows) {
                const int8_t* row = aux_base + static_cast<size_t>(idx) * kFtHalfDims;
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
                out_rows[count++] = row;
                v_psqt = _mm256_add_epi32(
                    v_psqt,
                    _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(
                        params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data()))));
            }
        };
#else
        psqt_aux.fill(0);
        auto push_aux_idx = [&](uint32_t idx) noexcept {
            if (count < max_rows) {
                out_rows[count++] = aux_base + static_cast<size_t>(idx) * kFtHalfDims;
                psqt_add_feat(psqt_aux, params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data());
            }
        };
#endif

        // 1. FullThreats [0..59807]
        // 1a. Pawn threats via 4 bitboard shifts (pawns only target N and R)
        const Bitboard nr_all = n_all | r_all;
        if (nr_all.any()) {
            for (Bitboard hits = wp.shift<Direction::NorthWest>() & nr_all; hits.any();) {
                const Square to = hits.pop_lsb();
                const Square from = static_cast<Square>(sq_index(to) - 7U);
                const uint32_t t_idx = full_threat_index_fast(orient, swap_color, 0, from, compact_nonking_piece(pos.piece_on(to)), to);
                if (t_idx < kThreatInputDims) push_aux_idx(t_idx);
            }
            for (Bitboard hits = wp.shift<Direction::NorthEast>() & nr_all; hits.any();) {
                const Square to = hits.pop_lsb();
                const Square from = static_cast<Square>(sq_index(to) - 9U);
                const uint32_t t_idx = full_threat_index_fast(orient, swap_color, 0, from, compact_nonking_piece(pos.piece_on(to)), to);
                if (t_idx < kThreatInputDims) push_aux_idx(t_idx);
            }
            for (Bitboard hits = bp.shift<Direction::SouthWest>() & nr_all; hits.any();) {
                const Square to = hits.pop_lsb();
                const Square from = static_cast<Square>(sq_index(to) + 9U);
                const uint32_t t_idx = full_threat_index_fast(orient, swap_color, 5, from, compact_nonking_piece(pos.piece_on(to)), to);
                if (t_idx < kThreatInputDims) push_aux_idx(t_idx);
            }
            for (Bitboard hits = bp.shift<Direction::SouthEast>() & nr_all; hits.any();) {
                const Square to = hits.pop_lsb();
                const Square from = static_cast<Square>(sq_index(to) + 7U);
                const uint32_t t_idx = full_threat_index_fast(orient, swap_color, 5, from, compact_nonking_piece(pos.piece_on(to)), to);
                if (t_idx < kThreatInputDims) push_aux_idx(t_idx);
            }
        }

        // 1b. Non-pawn threats (N, B, R, Q)
        const Bitboard minor_tgts = p_all | n_all | b_all | r_all;
        const Bitboard all_tgts   = minor_tgts | q_all;
        for (int c = 0; c < 2; ++c) {
            const Color col = static_cast<Color>(c);
            for (int pt = 1; pt < 5; ++pt) {
                Bitboard bb = pos.pieces(col, static_cast<PieceType>(pt));
                if (bb.empty()) continue;
                const int att_p = c * 5 + pt;
                const Bitboard tgts = (pt == 1 || pt == 4) ? all_tgts : minor_tgts;
                while (bb.any()) {
                    const Square from = bb.pop_lsb();
                    Bitboard hits = piece_attacks_pt(att_p, from, occ) & tgts;
                    while (hits.any()) {
                        const Square to = hits.pop_lsb();
                        const int tgt_p = compact_nonking_piece(pos.piece_on(to));
                        const uint32_t t_idx = full_threat_index_fast(orient, swap_color, att_p, from, tgt_p, to);
                        if (t_idx < kThreatInputDims) push_aux_idx(t_idx);
                    }
                }
            }
        }

        // 2. PP_3Wide [59808..64367]
        {
            Bitboard bb = wp;
            while (bb.any()) {
                const Square from = bb.pop_lsb();
                const Bitboard band(kFullThreats.pawn_pair_bb[sq_index(from)]);
                for (Bitboard ww = band & bb; ww.any();) {
                    const Square to = ww.pop_lsb();
                    push_aux_idx(pp_3wide_aux_index(perspective, ksq, Color::White, from, Color::White, to));
                }
                for (Bitboard wb = band & bp; wb.any();) {
                    const Square to = wb.pop_lsb();
                    push_aux_idx(pp_3wide_aux_index(perspective, ksq, Color::White, from, Color::Black, to));
                }
            }
            bb = bp;
            while (bb.any()) {
                const Square from = bb.pop_lsb();
                const Bitboard band(kFullThreats.pawn_pair_bb[sq_index(from)]);
                for (Bitboard bbk = band & bb; bbk.any();) {
                    const Square to = bbk.pop_lsb();
                    push_aux_idx(pp_3wide_aux_index(perspective, ksq, Color::Black, from, Color::Black, to));
                }
            }
        }

#if defined(__AVX2__)
        _mm256_store_si256(reinterpret_cast<__m256i*>(psqt_aux.data()), v_psqt);
#endif
        return count;
    }

    // Fused SIMD kernel: dst = src - sum(rem_psq) + sum(add_psq) - sum(rem_aux << 1) + sum(add_aux << 1)
    // Optionally stores the PSQ-only result into psq_cache before adding aux rows (for FinnyTable refresh).
    static void fused_update_mixed(
        const int16_t* src,
        int16_t* dst,
        int16_t* psq_cache,
        const int16_t* const* rem_psq, size_t num_rem_psq,
        const int16_t* const* add_psq, size_t num_add_psq,
        const int8_t*  const* rem_aux, size_t num_rem_aux,
        const int8_t*  const* add_aux, size_t num_add_aux) noexcept
    {
#if defined(__AVX512F__) && defined(__AVX512BW__)
        for (size_t i = 0; i < kFtHalfDims; i += 128) {
            __m512i a0 = _mm512_load_si512(reinterpret_cast<const __m512i*>(src + i));
            __m512i a1 = _mm512_load_si512(reinterpret_cast<const __m512i*>(src + i + 32));
            __m512i a2 = _mm512_load_si512(reinterpret_cast<const __m512i*>(src + i + 64));
            __m512i a3 = _mm512_load_si512(reinterpret_cast<const __m512i*>(src + i + 96));

            for (size_t r = 0; r < num_rem_psq; ++r) {
                const int16_t* w = rem_psq[r] + i;
                a0 = _mm512_sub_epi16(a0, _mm512_load_si512(reinterpret_cast<const __m512i*>(w)));
                a1 = _mm512_sub_epi16(a1, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 32)));
                a2 = _mm512_sub_epi16(a2, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 64)));
                a3 = _mm512_sub_epi16(a3, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 96)));
            }
            for (size_t a = 0; a < num_add_psq; ++a) {
                const int16_t* w = add_psq[a] + i;
                a0 = _mm512_add_epi16(a0, _mm512_load_si512(reinterpret_cast<const __m512i*>(w)));
                a1 = _mm512_add_epi16(a1, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 32)));
                a2 = _mm512_add_epi16(a2, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 64)));
                a3 = _mm512_add_epi16(a3, _mm512_load_si512(reinterpret_cast<const __m512i*>(w + 96)));
            }
            if (psq_cache != nullptr) {
                _mm512_store_si512(reinterpret_cast<__m512i*>(psq_cache + i),      a0);
                _mm512_store_si512(reinterpret_cast<__m512i*>(psq_cache + i + 32), a1);
                _mm512_store_si512(reinterpret_cast<__m512i*>(psq_cache + i + 64), a2);
                _mm512_store_si512(reinterpret_cast<__m512i*>(psq_cache + i + 96), a3);
            }
            for (size_t r = 0; r < num_rem_aux; ++r) {
                const int8_t* w = rem_aux[r] + i;
                a0 = _mm512_sub_epi16(a0, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w))), 1));
                a1 = _mm512_sub_epi16(a1, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 32))), 1));
                a2 = _mm512_sub_epi16(a2, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 64))), 1));
                a3 = _mm512_sub_epi16(a3, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 96))), 1));
            }
            for (size_t a = 0; a < num_add_aux; ++a) {
                const int8_t* w = add_aux[a] + i;
                a0 = _mm512_add_epi16(a0, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w))), 1));
                a1 = _mm512_add_epi16(a1, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 32))), 1));
                a2 = _mm512_add_epi16(a2, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 64))), 1));
                a3 = _mm512_add_epi16(a3, _mm512_slli_epi16(_mm512_cvtepi8_epi16(_mm256_loadu_si256(reinterpret_cast<const __m256i*>(w + 96))), 1));
            }
            _mm512_store_si512(reinterpret_cast<__m512i*>(dst + i),      a0);
            _mm512_store_si512(reinterpret_cast<__m512i*>(dst + i + 32), a1);
            _mm512_store_si512(reinterpret_cast<__m512i*>(dst + i + 64), a2);
            _mm512_store_si512(reinterpret_cast<__m512i*>(dst + i + 96), a3);
        }
#elif defined(__AVX2__)
        // Zero-spill 8-YMM register-blocked pass:
        // When psq_cache == nullptr (incremental hot path), accumulate int8 aux deltas first in 8 YMMs
        // (leaving 8 YMMs free for parallel sign-extend loads), shift-by-1 ONCE, then fold src + PSQ deltas.
        const bool has_aux = (num_rem_aux | num_add_aux) != 0U;
        if (psq_cache == nullptr) {
            if (has_aux) {
                for (size_t i = 0; i < kFtHalfDims; i += 128) {
                    __m256i d0 = _mm256_setzero_si256();
                    __m256i d1 = _mm256_setzero_si256();
                    __m256i d2 = _mm256_setzero_si256();
                    __m256i d3 = _mm256_setzero_si256();
                    __m256i d4 = _mm256_setzero_si256();
                    __m256i d5 = _mm256_setzero_si256();
                    __m256i d6 = _mm256_setzero_si256();
                    __m256i d7 = _mm256_setzero_si256();

                    for (size_t r = 0; r < num_rem_aux; ++r) {
                        const int8_t* w = rem_aux[r] + i;
                        d0 = _mm256_sub_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                        d1 = _mm256_sub_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                        d2 = _mm256_sub_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                        d3 = _mm256_sub_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                        d4 = _mm256_sub_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                        d5 = _mm256_sub_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                        d6 = _mm256_sub_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                        d7 = _mm256_sub_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                    }
                    for (size_t a = 0; a < num_add_aux; ++a) {
                        const int8_t* w = add_aux[a] + i;
                        d0 = _mm256_add_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                        d1 = _mm256_add_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                        d2 = _mm256_add_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                        d3 = _mm256_add_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                        d4 = _mm256_add_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                        d5 = _mm256_add_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                        d6 = _mm256_add_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                        d7 = _mm256_add_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                    }

                    __m256i a0 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i)),       _mm256_slli_epi16(d0, 1));
                    __m256i a1 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 16)),  _mm256_slli_epi16(d1, 1));
                    __m256i a2 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 32)),  _mm256_slli_epi16(d2, 1));
                    __m256i a3 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 48)),  _mm256_slli_epi16(d3, 1));
                    __m256i a4 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 64)),  _mm256_slli_epi16(d4, 1));
                    __m256i a5 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 80)),  _mm256_slli_epi16(d5, 1));
                    __m256i a6 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 96)),  _mm256_slli_epi16(d6, 1));
                    __m256i a7 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 112)), _mm256_slli_epi16(d7, 1));

                    for (size_t r = 0; r < num_rem_psq; ++r) {
                        const int16_t* w = rem_psq[r] + i;
                        a0 = _mm256_sub_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                        a1 = _mm256_sub_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                        a2 = _mm256_sub_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                        a3 = _mm256_sub_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                        a4 = _mm256_sub_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                        a5 = _mm256_sub_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                        a6 = _mm256_sub_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                        a7 = _mm256_sub_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                    }
                    for (size_t a = 0; a < num_add_psq; ++a) {
                        const int16_t* w = add_psq[a] + i;
                        a0 = _mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                        a1 = _mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                        a2 = _mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                        a3 = _mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                        a4 = _mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                        a5 = _mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                        a6 = _mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                        a7 = _mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                    }

                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i),       a0);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 16),  a1);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 32),  a2);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 48),  a3);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 64),  a4);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 80),  a5);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 96),  a6);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 112), a7);
                }
            } else {
                for (size_t i = 0; i < kFtHalfDims; i += 128) {
                    __m256i a0 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i));
                    __m256i a1 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 16));
                    __m256i a2 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 32));
                    __m256i a3 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 48));
                    __m256i a4 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 64));
                    __m256i a5 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 80));
                    __m256i a6 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 96));
                    __m256i a7 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 112));

                    for (size_t r = 0; r < num_rem_psq; ++r) {
                        const int16_t* w = rem_psq[r] + i;
                        a0 = _mm256_sub_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                        a1 = _mm256_sub_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                        a2 = _mm256_sub_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                        a3 = _mm256_sub_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                        a4 = _mm256_sub_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                        a5 = _mm256_sub_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                        a6 = _mm256_sub_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                        a7 = _mm256_sub_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                    }
                    for (size_t a = 0; a < num_add_psq; ++a) {
                        const int16_t* w = add_psq[a] + i;
                        a0 = _mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                        a1 = _mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                        a2 = _mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                        a3 = _mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                        a4 = _mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                        a5 = _mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                        a6 = _mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                        a7 = _mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                    }

                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i),       a0);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 16),  a1);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 32),  a2);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 48),  a3);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 64),  a4);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 80),  a5);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 96),  a6);
                    _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 112), a7);
                }
            }
        } else {
            // FinnyTable refresh path: update PSQ cache first, then add shifted aux delta without spilling
            for (size_t i = 0; i < kFtHalfDims; i += 128) {
                __m256i a0 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i));
                __m256i a1 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 16));
                __m256i a2 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 32));
                __m256i a3 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 48));
                __m256i a4 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 64));
                __m256i a5 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 80));
                __m256i a6 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 96));
                __m256i a7 = _mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 112));

                for (size_t r = 0; r < num_rem_psq; ++r) {
                    const int16_t* w = rem_psq[r] + i;
                    a0 = _mm256_sub_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    a1 = _mm256_sub_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    a2 = _mm256_sub_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    a3 = _mm256_sub_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    a4 = _mm256_sub_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    a5 = _mm256_sub_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    a6 = _mm256_sub_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    a7 = _mm256_sub_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }
                for (size_t a = 0; a < num_add_psq; ++a) {
                    const int16_t* w = add_psq[a] + i;
                    a0 = _mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    a1 = _mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    a2 = _mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    a3 = _mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    a4 = _mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    a5 = _mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    a6 = _mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    a7 = _mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }

                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i),       a0);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 16),  a1);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 32),  a2);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 48),  a3);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 64),  a4);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 80),  a5);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 96),  a6);
                _mm256_store_si256(reinterpret_cast<__m256i*>(psq_cache + i + 112), a7);

                if (has_aux) {
                    __m256i d0 = _mm256_setzero_si256();
                    __m256i d1 = _mm256_setzero_si256();
                    __m256i d2 = _mm256_setzero_si256();
                    __m256i d3 = _mm256_setzero_si256();
                    __m256i d4 = _mm256_setzero_si256();
                    __m256i d5 = _mm256_setzero_si256();
                    __m256i d6 = _mm256_setzero_si256();
                    __m256i d7 = _mm256_setzero_si256();
                    for (size_t r = 0; r < num_rem_aux; ++r) {
                        const int8_t* w = rem_aux[r] + i;
                        d0 = _mm256_sub_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                        d1 = _mm256_sub_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                        d2 = _mm256_sub_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                        d3 = _mm256_sub_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                        d4 = _mm256_sub_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                        d5 = _mm256_sub_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                        d6 = _mm256_sub_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                        d7 = _mm256_sub_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                    }
                    for (size_t a = 0; a < num_add_aux; ++a) {
                        const int8_t* w = add_aux[a] + i;
                        d0 = _mm256_add_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                        d1 = _mm256_add_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                        d2 = _mm256_add_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                        d3 = _mm256_add_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                        d4 = _mm256_add_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                        d5 = _mm256_add_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                        d6 = _mm256_add_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                        d7 = _mm256_add_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                    }
                    a0 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i)),       _mm256_slli_epi16(d0, 1));
                    a1 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 16)),  _mm256_slli_epi16(d1, 1));
                    a2 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 32)),  _mm256_slli_epi16(d2, 1));
                    a3 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 48)),  _mm256_slli_epi16(d3, 1));
                    a4 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 64)),  _mm256_slli_epi16(d4, 1));
                    a5 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 80)),  _mm256_slli_epi16(d5, 1));
                    a6 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 96)),  _mm256_slli_epi16(d6, 1));
                    a7 = _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(psq_cache + i + 112)), _mm256_slli_epi16(d7, 1));
                }
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i),       a0);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 16),  a1);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 32),  a2);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 48),  a3);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 64),  a4);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 80),  a5);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 96),  a6);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i + 112), a7);
            }
        }
#elif defined(__ARM_NEON) || defined(__aarch64__)
        for (size_t i = 0; i < kFtHalfDims; i += 32) {
            int16x8_t a0 = vld1q_s16(src + i);
            int16x8_t a1 = vld1q_s16(src + i + 8);
            int16x8_t a2 = vld1q_s16(src + i + 16);
            int16x8_t a3 = vld1q_s16(src + i + 24);
            for (size_t r = 0; r < num_rem_psq; ++r) {
                const int16_t* w = rem_psq[r] + i;
                a0 = vsubq_s16(a0, vld1q_s16(w));
                a1 = vsubq_s16(a1, vld1q_s16(w + 8));
                a2 = vsubq_s16(a2, vld1q_s16(w + 16));
                a3 = vsubq_s16(a3, vld1q_s16(w + 24));
            }
            for (size_t a = 0; a < num_add_psq; ++a) {
                const int16_t* w = add_psq[a] + i;
                a0 = vaddq_s16(a0, vld1q_s16(w));
                a1 = vaddq_s16(a1, vld1q_s16(w + 8));
                a2 = vaddq_s16(a2, vld1q_s16(w + 16));
                a3 = vaddq_s16(a3, vld1q_s16(w + 24));
            }
            if (psq_cache != nullptr) {
                vst1q_s16(psq_cache + i,      a0);
                vst1q_s16(psq_cache + i + 8,  a1);
                vst1q_s16(psq_cache + i + 16, a2);
                vst1q_s16(psq_cache + i + 24, a3);
            }
            for (size_t r = 0; r < num_rem_aux; ++r) {
                const int8_t* w = rem_aux[r] + i;
                a0 = vsubq_s16(a0, vshlq_n_s16(vmovl_s8(vld1_s8(w)), 1));
                a1 = vsubq_s16(a1, vshlq_n_s16(vmovl_s8(vld1_s8(w + 8)), 1));
                a2 = vsubq_s16(a2, vshlq_n_s16(vmovl_s8(vld1_s8(w + 16)), 1));
                a3 = vsubq_s16(a3, vshlq_n_s16(vmovl_s8(vld1_s8(w + 24)), 1));
            }
            for (size_t a = 0; a < num_add_aux; ++a) {
                const int8_t* w = add_aux[a] + i;
                a0 = vaddq_s16(a0, vshlq_n_s16(vmovl_s8(vld1_s8(w)), 1));
                a1 = vaddq_s16(a1, vshlq_n_s16(vmovl_s8(vld1_s8(w + 8)), 1));
                a2 = vaddq_s16(a2, vshlq_n_s16(vmovl_s8(vld1_s8(w + 16)), 1));
                a3 = vaddq_s16(a3, vshlq_n_s16(vmovl_s8(vld1_s8(w + 24)), 1));
            }
            vst1q_s16(dst + i,      a0);
            vst1q_s16(dst + i + 8,  a1);
            vst1q_s16(dst + i + 16, a2);
            vst1q_s16(dst + i + 24, a3);
        }
#else
        for (size_t i = 0; i < kFtHalfDims; ++i) {
            int32_t v = src[i];
            for (size_t r = 0; r < num_rem_psq; ++r) v -= rem_psq[r][i];
            for (size_t a = 0; a < num_add_psq; ++a) v += add_psq[a][i];
            if (psq_cache != nullptr) psq_cache[i] = static_cast<int16_t>(v);
            for (size_t r = 0; r < num_rem_aux; ++r) v -= static_cast<int32_t>(rem_aux[r][i]) * 2;
            for (size_t a = 0; a < num_add_aux; ++a) v += static_cast<int32_t>(add_aux[a][i]) * 2;
            dst[i] = static_cast<int16_t>(v);
        }
#endif
    }

    // Refresh a single perspective: AVX2 FinnyTable diff + fresh active FullThreats & PP_3Wide
    void refresh_perspective(const Position& pos, Color perspective, Accumulator& acc, FinnyTable* ft = nullptr) const noexcept {
        const Bitboard king_bb = pos.pieces(perspective, PieceType::King);
        if (king_bb.empty()) return;
        const Square ksq    = king_bb.lsb();
        const int    bucket = bullet_king_bucket(perspective, ksq);
        const bool   h_flip = bullet_h_flip(perspective, ksq) != 0U;

        auto& vec = acc[perspective];
        auto& psqt_out = acc.psqt(perspective);

        const int8_t* aux_rows[256];
        alignas(32) std::array<int32_t, kNumOutputBuckets> psqt_aux{};
        const size_t num_aux = collect_active_aux_rows(pos, perspective, ksq, aux_rows, 256, psqt_aux);

        if (ft != nullptr) {
            if (ft->network_id != network_id_) {
                ft->clear();
                ft->network_id = network_id_;
            }
            FinnyEntry& entry = ft->entries[static_cast<size_t>(perspective)][h_flip ? 1U : 0U][static_cast<size_t>(bucket)];
            if (!entry.valid) {
                entry.acc = params_->ft_biases;
                entry.psqt.fill(0);
                entry.pieces.fill(Piece::None);
                entry.piece_bb = Bitboard(0ULL);
                entry.valid = true;
            }

            const auto& cur_pieces = pos.mailbox();
            const Bitboard cur_occ = pos.occupancy();
            const Bitboard changed = get_changed_pieces(entry.pieces, cur_pieces);
            Bitboard removed = changed & entry.piece_bb;
            Bitboard added   = changed & cur_occ;

            const int16_t* rem_psq[32];
            const int16_t* add_psq[32];
            size_t num_rem = 0;
            size_t num_add = 0;

#if defined(__AVX2__)
            __m256i v_psqt = _mm256_load_si256(reinterpret_cast<const __m256i*>(entry.psqt.data()));
            while (removed.any()) {
                const Square sq = removed.pop_lsb();
                const int idx = bullet_feature_index(perspective, ksq, bucket, entry.pieces[sq_index(sq)], sq);
                if (idx >= 0) {
                    rem_psq[num_rem++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                    v_psqt = _mm256_sub_epi32(v_psqt, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[static_cast<size_t>(idx)].data()))));
                }
            }
            while (added.any()) {
                const Square sq = added.pop_lsb();
                const int idx = bullet_feature_index(perspective, ksq, bucket, cur_pieces[sq_index(sq)], sq);
                if (idx >= 0) {
                    add_psq[num_add++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                    v_psqt = _mm256_add_epi32(v_psqt, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[static_cast<size_t>(idx)].data()))));
                }
            }
            _mm256_store_si256(reinterpret_cast<__m256i*>(entry.psqt.data()), v_psqt);
            _mm256_store_si256(reinterpret_cast<__m256i*>(psqt_out.data()),
                _mm256_add_epi32(v_psqt, _mm256_load_si256(reinterpret_cast<const __m256i*>(psqt_aux.data()))));
#else
            while (removed.any()) {
                const Square sq = removed.pop_lsb();
                const int idx = bullet_feature_index(perspective, ksq, bucket, entry.pieces[sq_index(sq)], sq);
                if (idx >= 0) {
                    rem_psq[num_rem++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                    psqt_sub_feat(entry.psqt, params_->psqt_weights[static_cast<size_t>(idx)].data());
                }
            }
            while (added.any()) {
                const Square sq = added.pop_lsb();
                const int idx = bullet_feature_index(perspective, ksq, bucket, cur_pieces[sq_index(sq)], sq);
                if (idx >= 0) {
                    add_psq[num_add++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                    psqt_add_feat(entry.psqt, params_->psqt_weights[static_cast<size_t>(idx)].data());
                }
            }
            for (size_t b = 0; b < kNumOutputBuckets; ++b) {
                psqt_out[b] = entry.psqt[b] + psqt_aux[b];
            }
#endif
            entry.pieces   = cur_pieces;
            entry.piece_bb = cur_occ;

            fused_update_mixed(
                entry.acc.data(), vec.data(), (num_rem > 0 || num_add > 0) ? entry.acc.data() : nullptr,
                rem_psq, num_rem, add_psq, num_add, nullptr, 0, aux_rows, num_aux);
        } else {
            const int16_t* add_psq[32];
            size_t num_add = 0;
            psqt_out = psqt_aux;
            for (Square sq : pos.occupancy()) {
                const Piece p = pos.piece_on(sq);
                const int idx = bullet_feature_index(perspective, ksq, bucket, p, sq);
                if (idx >= 0) {
                    add_psq[num_add++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                    psqt_add_feat(psqt_out, params_->psqt_weights[static_cast<size_t>(idx)].data());
                }
            }
            fused_update_mixed(
                params_->ft_biases.data(), vec.data(), nullptr,
                nullptr, 0, add_psq, num_add, nullptr, 0, aux_rows, num_aux);
        }

        if (perspective == Color::White) {
            acc.white_king_sq  = ksq;
            acc.white_bucket   = bucket;
            acc.computed_white = true;
        } else {
            acc.black_king_sq  = ksq;
            acc.black_bucket   = bucket;
            acc.computed_black = true;
        }
    }

    // Same-half king-move hybrid refresh: single fused pass that updates new_entry in place,
    // reads old_entry without writing it back, and applies df's auxiliary deltas directly into child.
    void refresh_perspective_hybrid(
        const Position& pos, Color perspective,
        const Accumulator& parent, Accumulator& child,
        const DirtyFeatures& df, FinnyTable* ft) const noexcept
    {
        if (ft == nullptr) {
            refresh_perspective(pos, perspective, child, nullptr);
            return;
        }
        const Bitboard king_bb = pos.pieces(perspective, PieceType::King);
        if (king_bb.empty()) return;
        const Square new_ksq   = king_bb.lsb();
        const Square old_ksq   = (perspective == Color::White) ? parent.white_king_sq : parent.black_king_sq;
        const uint8_t old_flip = bullet_h_flip(perspective, old_ksq);
        const uint8_t new_flip = bullet_h_flip(perspective, new_ksq);
        if (old_flip != new_flip) {
            refresh_perspective(pos, perspective, child, ft);
            return;
        }

        if (ft->network_id != network_id_) {
            ft->clear();
            ft->network_id = network_id_;
        }

        const int old_bucket  = (perspective == Color::White) ? parent.white_bucket : parent.black_bucket;
        const int new_bucket  = bullet_king_bucket(perspective, new_ksq);
        const size_t flip_idx = (new_flip != 0U) ? 1U : 0U;

        const auto& cur_pieces = pos.mailbox();
        const Bitboard cur_occ = pos.occupancy();
        alignas(32) std::array<Piece, 64> prev_pieces = cur_pieces;
        Bitboard prev_occ = cur_occ;
        for (uint8_t a = 0; a < df.num_added; ++a) {
            prev_pieces[sq_index(df.added[a].sq)] = Piece::None;
            prev_occ.clear(df.added[a].sq);
        }
        for (uint8_t r = 0; r < df.num_removed; ++r) {
            prev_pieces[sq_index(df.removed[r].sq)] = df.removed[r].piece;
            prev_occ.set(df.removed[r].sq);
        }

        FinnyEntry& old_entry = ft->entries[static_cast<size_t>(perspective)][flip_idx][static_cast<size_t>(old_bucket)];
        FinnyEntry& new_entry = ft->entries[static_cast<size_t>(perspective)][flip_idx][static_cast<size_t>(new_bucket)];
        if (!old_entry.valid) {
            old_entry.acc = params_->ft_biases;
            old_entry.psqt.fill(0);
            old_entry.pieces.fill(Piece::None);
            old_entry.piece_bb = Bitboard(0ULL);
            old_entry.valid = true;
        }
        if (!new_entry.valid) {
            new_entry.acc = params_->ft_biases;
            new_entry.psqt.fill(0);
            new_entry.pieces.fill(Piece::None);
            new_entry.piece_bb = Bitboard(0ULL);
            new_entry.valid = true;
        }

        const Bitboard old_chg = get_changed_pieces(old_entry.pieces, prev_pieces);
        Bitboard old_rem_bb = old_chg & old_entry.piece_bb;
        Bitboard old_add_bb = old_chg & prev_occ;

        const Bitboard new_chg = get_changed_pieces(new_entry.pieces, cur_pieces);
        Bitboard new_rem_bb = new_chg & new_entry.piece_bb;
        Bitboard new_add_bb = new_chg & cur_occ;

        const int16_t* new_rem_psq[32];
        const int16_t* new_add_psq[32];
        const int16_t* old_rem_psq[32];
        const int16_t* old_add_psq[32];
        uint32_t new_rem_pidx[32], new_add_pidx[32], old_rem_pidx[32], old_add_pidx[32];
        size_t n_nr = 0, n_na = 0, n_or = 0, n_oa = 0;

        while (new_rem_bb.any()) {
            const Square sq = new_rem_bb.pop_lsb();
            const int idx = bullet_feature_index(perspective, new_ksq, new_bucket, new_entry.pieces[sq_index(sq)], sq);
            if (idx >= 0) {
                new_rem_psq[n_nr]  = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                new_rem_pidx[n_nr] = static_cast<uint32_t>(idx);
                ++n_nr;
            }
        }
        while (new_add_bb.any()) {
            const Square sq = new_add_bb.pop_lsb();
            const int idx = bullet_feature_index(perspective, new_ksq, new_bucket, cur_pieces[sq_index(sq)], sq);
            if (idx >= 0) {
                new_add_psq[n_na]  = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                new_add_pidx[n_na] = static_cast<uint32_t>(idx);
                ++n_na;
            }
        }
        while (old_rem_bb.any()) {
            const Square sq = old_rem_bb.pop_lsb();
            const int idx = bullet_feature_index(perspective, old_ksq, old_bucket, old_entry.pieces[sq_index(sq)], sq);
            if (idx >= 0) {
                old_rem_psq[n_or]  = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                old_rem_pidx[n_or] = static_cast<uint32_t>(idx);
                ++n_or;
            }
        }
        while (old_add_bb.any()) {
            const Square sq = old_add_bb.pop_lsb();
            const int idx = bullet_feature_index(perspective, old_ksq, old_bucket, prev_pieces[sq_index(sq)], sq);
            if (idx >= 0) {
                old_add_psq[n_oa]  = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                old_add_pidx[n_oa] = static_cast<uint32_t>(idx);
                ++n_oa;
            }
        }

        constexpr size_t kMaxAuxRows = DirtyFeatures::kMaxThreatChanged + 64;
        const int8_t* rem_aux[kMaxAuxRows];
        const int8_t* add_aux[kMaxAuxRows];
        uint32_t rem_aux_pidx[kMaxAuxRows];
        uint32_t add_aux_pidx[kMaxAuxRows];
        size_t num_rem_aux = 0, num_add_aux = 0;
        size_t num_rem_aux_p = 0, num_add_aux_p = 0;

        const uint8_t orient     = perspective_orient(perspective, new_ksq);
        const bool    swap_color = (perspective == Color::Black);
        const int8_t* aux_base   = params_->aux_ft_weights.data();

        for (size_t t = 0; t < df.num_rem_threats; ++t) {
            const ThreatDelta td = df.rem_threats[t];
            const uint32_t idx = full_threat_index_fast(orient, swap_color, td.att_abs_p(), td.from_sq(), td.tgt_abs_p(), td.to_sq());
            if (idx < kThreatInputDims && num_rem_aux < kMaxAuxRows) {
                const int8_t* row = aux_base + static_cast<size_t>(idx) * kFtHalfDims;
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                rem_aux[num_rem_aux++] = row;
                rem_aux_pidx[num_rem_aux_p++] = static_cast<uint32_t>(kPsqInputDims) + idx;
            }
        }
        for (size_t t = 0; t < df.num_add_threats; ++t) {
            const ThreatDelta td = df.add_threats[t];
            const uint32_t idx = full_threat_index_fast(orient, swap_color, td.att_abs_p(), td.from_sq(), td.tgt_abs_p(), td.to_sq());
            if (idx < kThreatInputDims && num_add_aux < kMaxAuxRows) {
                const int8_t* row = aux_base + static_cast<size_t>(idx) * kFtHalfDims;
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                add_aux[num_add_aux++] = row;
                add_aux_pidx[num_add_aux_p++] = static_cast<uint32_t>(kPsqInputDims) + idx;
            }
        }
        alignas(32) std::array<int32_t, kNumOutputBuckets> psqt_pp_delta{};
        if (df.pawns_changed) {
            collect_pp_delta_rows(perspective, new_ksq, df, rem_aux, num_rem_aux, add_aux, num_add_aux, kMaxAuxRows, psqt_pp_delta);
        }

        const bool warm_old = (n_or + n_oa > 4U);
        const auto& src_acc  = parent[perspective];
        auto&       dst_acc  = child[perspective];
        const auto& src_psqt = parent.psqt(perspective);
        auto&       dst_psqt = child.psqt(perspective);

        // Update new_entry.psqt (and old_entry.psqt only when cold/stale) + child.psqt in registers
#if defined(__AVX2__)
        __m256i v_new = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.psqt.data()));
        for (size_t k = 0; k < n_nr; ++k) v_new = _mm256_sub_epi32(v_new, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[new_rem_pidx[k]].data()))));
        for (size_t k = 0; k < n_na; ++k) v_new = _mm256_add_epi32(v_new, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[new_add_pidx[k]].data()))));
        _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.psqt.data()), v_new);

        __m256i v_old = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.psqt.data()));
        for (size_t k = 0; k < n_or; ++k) v_old = _mm256_sub_epi32(v_old, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[old_rem_pidx[k]].data()))));
        for (size_t k = 0; k < n_oa; ++k) v_old = _mm256_add_epi32(v_old, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[old_add_pidx[k]].data()))));
        if (warm_old) {
            _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.psqt.data()), v_old);
        }

        __m256i v_dst = _mm256_sub_epi32(_mm256_add_epi32(v_new, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_psqt.data()))), v_old);
        v_dst = _mm256_add_epi32(v_dst, _mm256_load_si256(reinterpret_cast<const __m256i*>(psqt_pp_delta.data())));
        for (size_t k = 0; k < num_rem_aux_p; ++k) v_dst = _mm256_sub_epi32(v_dst, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[rem_aux_pidx[k]].data()))));
        for (size_t k = 0; k < num_add_aux_p; ++k) v_dst = _mm256_add_epi32(v_dst, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[add_aux_pidx[k]].data()))));
        _mm256_store_si256(reinterpret_cast<__m256i*>(dst_psqt.data()), v_dst);

        // Single fused 8-YMM pass: updates new_entry.acc, warms old_entry.acc only when stale, writes dst_acc
        const bool has_aux = (num_rem_aux | num_add_aux) != 0U;
        for (size_t i = 0; i < kFtHalfDims; i += 128) {
            if (warm_old) {
                __m256i o0 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i));
                __m256i o1 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 16));
                __m256i o2 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 32));
                __m256i o3 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 48));
                __m256i o4 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 64));
                __m256i o5 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 80));
                __m256i o6 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 96));
                __m256i o7 = _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 112));
                for (size_t k = 0; k < n_or; ++k) {
                    const int16_t* w = old_rem_psq[k] + i;
                    o0 = _mm256_sub_epi16(o0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    o1 = _mm256_sub_epi16(o1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    o2 = _mm256_sub_epi16(o2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    o3 = _mm256_sub_epi16(o3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    o4 = _mm256_sub_epi16(o4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    o5 = _mm256_sub_epi16(o5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    o6 = _mm256_sub_epi16(o6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    o7 = _mm256_sub_epi16(o7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }
                for (size_t k = 0; k < n_oa; ++k) {
                    const int16_t* w = old_add_psq[k] + i;
                    o0 = _mm256_add_epi16(o0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    o1 = _mm256_add_epi16(o1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    o2 = _mm256_add_epi16(o2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    o3 = _mm256_add_epi16(o3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    o4 = _mm256_add_epi16(o4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    o5 = _mm256_add_epi16(o5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    o6 = _mm256_add_epi16(o6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    o7 = _mm256_add_epi16(o7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i),       o0);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 16),  o1);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 32),  o2);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 48),  o3);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 64),  o4);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 80),  o5);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 96),  o6);
                _mm256_store_si256(reinterpret_cast<__m256i*>(old_entry.acc.data() + i + 112), o7);
            }

            __m256i a0 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i));
            __m256i a1 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 16));
            __m256i a2 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 32));
            __m256i a3 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 48));
            __m256i a4 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 64));
            __m256i a5 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 80));
            __m256i a6 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 96));
            __m256i a7 = _mm256_load_si256(reinterpret_cast<const __m256i*>(new_entry.acc.data() + i + 112));

            for (size_t k = 0; k < n_nr; ++k) {
                const int16_t* w = new_rem_psq[k] + i;
                a0 = _mm256_sub_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                a1 = _mm256_sub_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                a2 = _mm256_sub_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                a3 = _mm256_sub_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                a4 = _mm256_sub_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                a5 = _mm256_sub_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                a6 = _mm256_sub_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                a7 = _mm256_sub_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
            }
            for (size_t k = 0; k < n_na; ++k) {
                const int16_t* w = new_add_psq[k] + i;
                a0 = _mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                a1 = _mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                a2 = _mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                a3 = _mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                a4 = _mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                a5 = _mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                a6 = _mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                a7 = _mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
            }
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i),       a0);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 16),  a1);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 32),  a2);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 48),  a3);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 64),  a4);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 80),  a5);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 96),  a6);
            _mm256_store_si256(reinterpret_cast<__m256i*>(new_entry.acc.data() + i + 112), a7);

            a0 = _mm256_sub_epi16(_mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i))),       _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i)));
            a1 = _mm256_sub_epi16(_mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 16))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 16)));
            a2 = _mm256_sub_epi16(_mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 32))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 32)));
            a3 = _mm256_sub_epi16(_mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 48))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 48)));
            a4 = _mm256_sub_epi16(_mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 64))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 64)));
            a5 = _mm256_sub_epi16(_mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 80))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 80)));
            a6 = _mm256_sub_epi16(_mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 96))),  _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 96)));
            a7 = _mm256_sub_epi16(_mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(src_acc.data() + i + 112))), _mm256_load_si256(reinterpret_cast<const __m256i*>(old_entry.acc.data() + i + 112)));

            if (!warm_old) {
                for (size_t k = 0; k < n_or; ++k) {
                    const int16_t* w = old_rem_psq[k] + i;
                    a0 = _mm256_add_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    a1 = _mm256_add_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    a2 = _mm256_add_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    a3 = _mm256_add_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    a4 = _mm256_add_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    a5 = _mm256_add_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    a6 = _mm256_add_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    a7 = _mm256_add_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }
                for (size_t k = 0; k < n_oa; ++k) {
                    const int16_t* w = old_add_psq[k] + i;
                    a0 = _mm256_sub_epi16(a0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w)));
                    a1 = _mm256_sub_epi16(a1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 16)));
                    a2 = _mm256_sub_epi16(a2, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 32)));
                    a3 = _mm256_sub_epi16(a3, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 48)));
                    a4 = _mm256_sub_epi16(a4, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 64)));
                    a5 = _mm256_sub_epi16(a5, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 80)));
                    a6 = _mm256_sub_epi16(a6, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 96)));
                    a7 = _mm256_sub_epi16(a7, _mm256_load_si256(reinterpret_cast<const __m256i*>(w + 112)));
                }
            }

            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i),       a0);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 16),  a1);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 32),  a2);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 48),  a3);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 64),  a4);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 80),  a5);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 96),  a6);
            _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 112), a7);

            if (has_aux) {
                __m256i d0 = _mm256_setzero_si256();
                __m256i d1 = _mm256_setzero_si256();
                __m256i d2 = _mm256_setzero_si256();
                __m256i d3 = _mm256_setzero_si256();
                __m256i d4 = _mm256_setzero_si256();
                __m256i d5 = _mm256_setzero_si256();
                __m256i d6 = _mm256_setzero_si256();
                __m256i d7 = _mm256_setzero_si256();
                for (size_t r = 0; r < num_rem_aux; ++r) {
                    const int8_t* w = rem_aux[r] + i;
                    d0 = _mm256_sub_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                    d1 = _mm256_sub_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                    d2 = _mm256_sub_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                    d3 = _mm256_sub_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                    d4 = _mm256_sub_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                    d5 = _mm256_sub_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                    d6 = _mm256_sub_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                    d7 = _mm256_sub_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                }
                for (size_t a = 0; a < num_add_aux; ++a) {
                    const int8_t* w = add_aux[a] + i;
                    d0 = _mm256_add_epi16(d0, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w))));
                    d1 = _mm256_add_epi16(d1, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 16))));
                    d2 = _mm256_add_epi16(d2, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 32))));
                    d3 = _mm256_add_epi16(d3, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 48))));
                    d4 = _mm256_add_epi16(d4, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 64))));
                    d5 = _mm256_add_epi16(d5, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 80))));
                    d6 = _mm256_add_epi16(d6, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 96))));
                    d7 = _mm256_add_epi16(d7, _mm256_cvtepi8_epi16(_mm_loadu_si128(reinterpret_cast<const __m128i*>(w + 112))));
                }
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i),       _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i)),       _mm256_slli_epi16(d0, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 16),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 16)),  _mm256_slli_epi16(d1, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 32),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 32)),  _mm256_slli_epi16(d2, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 48),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 48)),  _mm256_slli_epi16(d3, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 64),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 64)),  _mm256_slli_epi16(d4, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 80),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 80)),  _mm256_slli_epi16(d5, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 96),  _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 96)),  _mm256_slli_epi16(d6, 1)));
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst_acc.data() + i + 112), _mm256_add_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(dst_acc.data() + i + 112)), _mm256_slli_epi16(d7, 1)));
            }
        }
        if (warm_old) {
            old_entry.pieces   = prev_pieces;
            old_entry.piece_bb = prev_occ;
        }
#else
        for (size_t k = 0; k < n_nr; ++k) psqt_sub_feat(new_entry.psqt, params_->psqt_weights[new_rem_pidx[k]].data());
        for (size_t k = 0; k < n_na; ++k) psqt_add_feat(new_entry.psqt, params_->psqt_weights[new_add_pidx[k]].data());
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            dst_psqt[b] = src_psqt[b] - old_entry.psqt[b] + new_entry.psqt[b] + psqt_pp_delta[b];
        }
        for (size_t k = 0; k < n_or; ++k) psqt_add_feat(dst_psqt, params_->psqt_weights[old_rem_pidx[k]].data());
        for (size_t k = 0; k < n_oa; ++k) psqt_sub_feat(dst_psqt, params_->psqt_weights[old_add_pidx[k]].data());
        for (size_t k = 0; k < num_rem_aux_p; ++k) psqt_sub_feat(dst_psqt, params_->psqt_weights[rem_aux_pidx[k]].data());
        for (size_t k = 0; k < num_add_aux_p; ++k) psqt_add_feat(dst_psqt, params_->psqt_weights[add_aux_pidx[k]].data());

        for (size_t i = 0; i < kFtHalfDims; ++i) {
            int32_t nv = new_entry.acc[i];
            for (size_t k = 0; k < n_nr; ++k) nv -= new_rem_psq[k][i];
            for (size_t k = 0; k < n_na; ++k) nv += new_add_psq[k][i];
            new_entry.acc[i] = static_cast<int16_t>(nv);

            int32_t dv = nv + src_acc[i] - old_entry.acc[i];
            for (size_t k = 0; k < n_or; ++k) dv += old_rem_psq[k][i];
            for (size_t k = 0; k < n_oa; ++k) dv -= old_add_psq[k][i];
            for (size_t r = 0; r < num_rem_aux; ++r) dv -= static_cast<int32_t>(rem_aux[r][i]) * 2;
            for (size_t a = 0; a < num_add_aux; ++a) dv += static_cast<int32_t>(add_aux[a][i]) * 2;
            dst_acc[i] = static_cast<int16_t>(dv);
        }
#endif

        new_entry.pieces   = cur_pieces;
        new_entry.piece_bb = cur_occ;

        if (perspective == Color::White) {
            child.white_king_sq  = new_ksq;
            child.white_bucket   = new_bucket;
            child.computed_white = true;
        } else {
            child.black_king_sq  = new_ksq;
            child.black_bucket   = new_bucket;
            child.computed_black = true;
        }
    }

    void refresh_accumulator(const Position& pos, Accumulator& acc, FinnyTable* ft = nullptr) const noexcept {
        refresh_perspective(pos, Color::White, acc, ft);
        refresh_perspective(pos, Color::Black, acc, ft);
    }

    // Collect PP_3Wide diff rows & PSQT delta for a perspective (skipped entirely when !df.pawns_changed)
    void collect_pp_delta_rows(
        Color perspective, Square ksq, const DirtyFeatures& df,
        const int8_t** rem_aux, size_t& num_rem_aux,
        const int8_t** add_aux, size_t& num_add_aux,
        size_t max_aux,
        std::array<int32_t, kNumOutputBuckets>& psqt_delta) const noexcept
    {
        if (!df.pawns_changed) return;

        auto emit_pp = [&](Bitboard updated_w, Bitboard updated_b, Bitboard pawns_w, Bitboard pawns_b,
                           const int8_t** out, size_t& cnt, bool is_add) noexcept {
            const Bitboard unchanged = (pawns_w | pawns_b) & ~(updated_w | updated_b);
            for (Bitboard u = updated_w | updated_b; u.any();) {
                const Square a = u.pop_lsb();
                const Bitboard mask = Bitboard(kFullThreats.pawn_pair_bb[sq_index(a)]) & (unchanged | u);
                const Color a_col = pawns_b.test(a) ? Color::Black : Color::White;
                for (Bitboard pb = pawns_b & mask; pb.any();) {
                    const Square b = pb.pop_lsb();
                    if (cnt < max_aux) {
                        const uint32_t idx = pp_3wide_aux_index(perspective, ksq, a_col, a, Color::Black, b);
                        out[cnt++] = &params_->aux_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                        if (is_add) psqt_add_feat(psqt_delta, params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data());
                        else        psqt_sub_feat(psqt_delta, params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data());
                    }
                }
                for (Bitboard pw = pawns_w & mask; pw.any();) {
                    const Square b = pw.pop_lsb();
                    if (cnt < max_aux) {
                        const uint32_t idx = pp_3wide_aux_index(perspective, ksq, a_col, a, Color::White, b);
                        out[cnt++] = &params_->aux_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                        if (is_add) psqt_add_feat(psqt_delta, params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data());
                        else        psqt_sub_feat(psqt_delta, params_->psqt_weights[kPsqInputDims + static_cast<size_t>(idx)].data());
                    }
                }
            }
        };

        emit_pp(df.pawns_before[0] & ~df.pawns_after[0], df.pawns_before[1] & ~df.pawns_after[1],
                df.pawns_before[0], df.pawns_before[1], rem_aux, num_rem_aux, false);
        emit_pp(df.pawns_after[0] & ~df.pawns_before[0], df.pawns_after[1] & ~df.pawns_before[1],
                df.pawns_after[0], df.pawns_after[1], add_aux, num_add_aux, true);
    }

    void apply_delta_perspective(
        Color perspective, Square ksq, int bucket, const DirtyFeatures& df,
        const std::array<int16_t, kFtHalfDims>& src,
        std::array<int16_t, kFtHalfDims>& dst,
        const std::array<int32_t, kNumOutputBuckets>& src_psqt,
        std::array<int32_t, kNumOutputBuckets>& dst_psqt,
        bool reverse = false) const noexcept
    {
        constexpr size_t kMaxAuxRows = DirtyFeatures::kMaxThreatChanged + 64;
        const int16_t* rem_psq[DirtyFeatures::kMaxChanged];
        const int16_t* add_psq[DirtyFeatures::kMaxChanged];
        const int8_t*  rem_aux[kMaxAuxRows];
        const int8_t*  add_aux[kMaxAuxRows];
        uint32_t rem_psqt_idx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        uint32_t add_psqt_idx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        size_t num_rem_psq = 0, num_add_psq = 0;
        size_t num_rem_aux = 0, num_add_aux = 0;
        size_t num_rem_psqt = 0, num_add_psqt = 0;

        const uint8_t orient     = perspective_orient(perspective, ksq);
        const bool    swap_color = (perspective == Color::Black);
        const int8_t* aux_base   = params_->aux_ft_weights.data();

        for (size_t t = 0; t < df.num_rem_threats; ++t) {
            const ThreatDelta td = df.rem_threats[t];
            const uint32_t idx = full_threat_index_fast(orient, swap_color, td.att_abs_p(), td.from_sq(), td.tgt_abs_p(), td.to_sq());
            if (idx < kThreatInputDims && num_rem_aux < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(idx) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                rem_aux[num_rem_aux++] = row;
                rem_psqt_idx[num_rem_psqt++] = static_cast<uint32_t>(kPsqInputDims) + idx;
            }
        }
        for (size_t t = 0; t < df.num_add_threats; ++t) {
            const ThreatDelta td = df.add_threats[t];
            const uint32_t idx = full_threat_index_fast(orient, swap_color, td.att_abs_p(), td.from_sq(), td.tgt_abs_p(), td.to_sq());
            if (idx < kThreatInputDims && num_add_aux < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(idx) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                add_aux[num_add_aux++] = row;
                add_psqt_idx[num_add_psqt++] = static_cast<uint32_t>(kPsqInputDims) + idx;
            }
        }

        for (size_t r = 0; r < df.num_removed; ++r) {
            const int idx = bullet_feature_index(perspective, ksq, bucket, df.removed[r].piece, df.removed[r].sq);
            if (idx >= 0) {
                rem_psq[num_rem_psq++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                rem_psqt_idx[num_rem_psqt++] = static_cast<uint32_t>(idx);
            }
        }
        for (size_t a = 0; a < df.num_added; ++a) {
            const int idx = bullet_feature_index(perspective, ksq, bucket, df.added[a].piece, df.added[a].sq);
            if (idx >= 0) {
                add_psq[num_add_psq++] = &params_->psq_ft_weights[static_cast<size_t>(idx) * kFtHalfDims];
                add_psqt_idx[num_add_psqt++] = static_cast<uint32_t>(idx);
            }
        }

        alignas(32) std::array<int32_t, kNumOutputBuckets> psqt_delta{};
        if (df.pawns_changed) {
            collect_pp_delta_rows(perspective, ksq, df, rem_aux, num_rem_aux, add_aux, num_add_aux, kMaxAuxRows, psqt_delta);
        }

#if defined(__AVX2__)
        __m256i v_psqt = _mm256_load_si256(reinterpret_cast<const __m256i*>(psqt_delta.data()));
        for (size_t i = 0; i < num_rem_psqt; ++i) {
            v_psqt = _mm256_sub_epi32(v_psqt, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[rem_psqt_idx[i]].data()))));
        }
        for (size_t i = 0; i < num_add_psqt; ++i) {
            v_psqt = _mm256_add_epi32(v_psqt, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[add_psqt_idx[i]].data()))));
        }
        const __m256i v_src = _mm256_load_si256(reinterpret_cast<const __m256i*>(src_psqt.data()));
        _mm256_store_si256(reinterpret_cast<__m256i*>(dst_psqt.data()),
            reverse ? _mm256_sub_epi32(v_src, v_psqt) : _mm256_add_epi32(v_src, v_psqt));
#else
        for (size_t i = 0; i < num_rem_psqt; ++i) psqt_sub_feat(psqt_delta, params_->psqt_weights[rem_psqt_idx[i]].data());
        for (size_t i = 0; i < num_add_psqt; ++i) psqt_add_feat(psqt_delta, params_->psqt_weights[add_psqt_idx[i]].data());
        if (!reverse) {
            for (size_t b = 0; b < kNumOutputBuckets; ++b) dst_psqt[b] = src_psqt[b] + psqt_delta[b];
        } else {
            for (size_t b = 0; b < kNumOutputBuckets; ++b) dst_psqt[b] = src_psqt[b] - psqt_delta[b];
        }
#endif

        if (!reverse) {
            fused_update_mixed(src.data(), dst.data(), nullptr,
                rem_psq, num_rem_psq, add_psq, num_add_psq,
                rem_aux, num_rem_aux, add_aux, num_add_aux);
        } else {
            fused_update_mixed(src.data(), dst.data(), nullptr,
                add_psq, num_add_psq, rem_psq, num_rem_psq,
                add_aux, num_add_aux, rem_aux, num_rem_aux);
        }
    }

    // Joint dual-perspective incremental update: unpacks DirtyFeatures once, issues low-locality
    // prefetches ahead of time, accumulates PSQT in registers while lines fetch, then runs zero-spill SIMD.
    void apply_delta_both(
        const DirtyFeatures& df,
        const Accumulator& src,
        Accumulator& dst) const noexcept
    {
        constexpr size_t kMaxAuxRows = DirtyFeatures::kMaxThreatChanged + 64;
        const Square w_ksq = src.white_king_sq;
        const int    w_bkt = src.white_bucket;
        const Square b_ksq = src.black_king_sq;
        const int    b_bkt = src.black_bucket;
        const uint8_t w_orient = perspective_orient(Color::White, w_ksq);
        const uint8_t b_orient = perspective_orient(Color::Black, b_ksq);
        const int8_t* aux_base = params_->aux_ft_weights.data();

        const int16_t* w_rem_psq[DirtyFeatures::kMaxChanged];
        const int16_t* w_add_psq[DirtyFeatures::kMaxChanged];
        const int16_t* b_rem_psq[DirtyFeatures::kMaxChanged];
        const int16_t* b_add_psq[DirtyFeatures::kMaxChanged];
        const int8_t*  w_rem_aux[kMaxAuxRows];
        const int8_t*  w_add_aux[kMaxAuxRows];
        const int8_t*  b_rem_aux[kMaxAuxRows];
        const int8_t*  b_add_aux[kMaxAuxRows];
        uint32_t w_rem_pidx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        uint32_t w_add_pidx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        uint32_t b_rem_pidx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        uint32_t b_add_pidx[DirtyFeatures::kMaxChanged + kMaxAuxRows];
        size_t wn_rp = 0, wn_ap = 0, bn_rp = 0, bn_ap = 0;
        size_t wn_ra = 0, wn_aa = 0, bn_ra = 0, bn_aa = 0;
        size_t wn_r_psqt = 0, wn_a_psqt = 0, bn_r_psqt = 0, bn_a_psqt = 0;

        // 1. Collect threat indices and issue low-locality prefetches first to maximize memory overlap
        for (size_t t = 0; t < df.num_rem_threats; ++t) {
            const ThreatDelta td = df.rem_threats[t];
            const int    ap   = td.att_abs_p();
            const Square fsq  = td.from_sq();
            const int    tp   = td.tgt_abs_p();
            const Square tsq  = td.to_sq();
            const uint32_t wi = full_threat_index_fast(w_orient, false, ap, fsq, tp, tsq);
            if (wi < kThreatInputDims && wn_ra < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(wi) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                w_rem_aux[wn_ra++] = row;
                w_rem_pidx[wn_r_psqt++] = static_cast<uint32_t>(kPsqInputDims) + wi;
            }
            const uint32_t bi = full_threat_index_fast(b_orient, true, ap, fsq, tp, tsq);
            if (bi < kThreatInputDims && bn_ra < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(bi) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                b_rem_aux[bn_ra++] = row;
                b_rem_pidx[bn_r_psqt++] = static_cast<uint32_t>(kPsqInputDims) + bi;
            }
        }
        for (size_t t = 0; t < df.num_add_threats; ++t) {
            const ThreatDelta td = df.add_threats[t];
            const int    ap   = td.att_abs_p();
            const Square fsq  = td.from_sq();
            const int    tp   = td.tgt_abs_p();
            const Square tsq  = td.to_sq();
            const uint32_t wi = full_threat_index_fast(w_orient, false, ap, fsq, tp, tsq);
            if (wi < kThreatInputDims && wn_aa < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(wi) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                w_add_aux[wn_aa++] = row;
                w_add_pidx[wn_a_psqt++] = static_cast<uint32_t>(kPsqInputDims) + wi;
            }
            const uint32_t bi = full_threat_index_fast(b_orient, true, ap, fsq, tp, tsq);
            if (bi < kThreatInputDims && bn_aa < kMaxAuxRows) {
                const int8_t* row = aux_base + (static_cast<size_t>(bi) * kFtHalfDims);
#if defined(__AVX2__) || defined(__SSE2__)
                _mm_prefetch(reinterpret_cast<const char*>(row), _MM_HINT_T0);
#endif
                b_add_aux[bn_aa++] = row;
                b_add_pidx[bn_a_psqt++] = static_cast<uint32_t>(kPsqInputDims) + bi;
            }
        }

        // 2. Collect PSQ indices
        for (size_t r = 0; r < df.num_removed; ++r) {
            const Piece  p  = df.removed[r].piece;
            const Square sq = df.removed[r].sq;
            const int wi = bullet_feature_index(Color::White, w_ksq, w_bkt, p, sq);
            if (wi >= 0) {
                w_rem_psq[wn_rp++] = &params_->psq_ft_weights[static_cast<size_t>(wi) * kFtHalfDims];
                w_rem_pidx[wn_r_psqt++] = static_cast<uint32_t>(wi);
            }
            const int bi = bullet_feature_index(Color::Black, b_ksq, b_bkt, p, sq);
            if (bi >= 0) {
                b_rem_psq[bn_rp++] = &params_->psq_ft_weights[static_cast<size_t>(bi) * kFtHalfDims];
                b_rem_pidx[bn_r_psqt++] = static_cast<uint32_t>(bi);
            }
        }
        for (size_t a = 0; a < df.num_added; ++a) {
            const Piece  p  = df.added[a].piece;
            const Square sq = df.added[a].sq;
            const int wi = bullet_feature_index(Color::White, w_ksq, w_bkt, p, sq);
            if (wi >= 0) {
                w_add_psq[wn_ap++] = &params_->psq_ft_weights[static_cast<size_t>(wi) * kFtHalfDims];
                w_add_pidx[wn_a_psqt++] = static_cast<uint32_t>(wi);
            }
            const int bi = bullet_feature_index(Color::Black, b_ksq, b_bkt, p, sq);
            if (bi >= 0) {
                b_add_psq[bn_ap++] = &params_->psq_ft_weights[static_cast<size_t>(bi) * kFtHalfDims];
                b_add_pidx[bn_a_psqt++] = static_cast<uint32_t>(bi);
            }
        }

        alignas(32) std::array<int32_t, kNumOutputBuckets> w_psqt_delta{};
        alignas(32) std::array<int32_t, kNumOutputBuckets> b_psqt_delta{};
        if (df.pawns_changed) {
            collect_pp_delta_rows(Color::White, w_ksq, df, w_rem_aux, wn_ra, w_add_aux, wn_aa, kMaxAuxRows, w_psqt_delta);
            collect_pp_delta_rows(Color::Black, b_ksq, df, b_rem_aux, bn_ra, b_add_aux, bn_aa, kMaxAuxRows, b_psqt_delta);
        }

        // 3. Register-resident PSQT accumulation (overlaps with prefetched aux rows)
#if defined(__AVX2__)
        __m256i vw = _mm256_add_epi32(
            _mm256_load_si256(reinterpret_cast<const __m256i*>(src.psqt_white.data())),
            _mm256_load_si256(reinterpret_cast<const __m256i*>(w_psqt_delta.data())));
        for (size_t i = 0; i < wn_r_psqt; ++i) {
            vw = _mm256_sub_epi32(vw, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[w_rem_pidx[i]].data()))));
        }
        for (size_t i = 0; i < wn_a_psqt; ++i) {
            vw = _mm256_add_epi32(vw, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[w_add_pidx[i]].data()))));
        }
        _mm256_store_si256(reinterpret_cast<__m256i*>(dst.psqt_white.data()), vw);

        __m256i vb = _mm256_add_epi32(
            _mm256_load_si256(reinterpret_cast<const __m256i*>(src.psqt_black.data())),
            _mm256_load_si256(reinterpret_cast<const __m256i*>(b_psqt_delta.data())));
        for (size_t i = 0; i < bn_r_psqt; ++i) {
            vb = _mm256_sub_epi32(vb, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[b_rem_pidx[i]].data()))));
        }
        for (size_t i = 0; i < bn_a_psqt; ++i) {
            vb = _mm256_add_epi32(vb, _mm256_cvtepi16_epi32(_mm_loadu_si128(reinterpret_cast<const __m128i*>(params_->psqt_weights[b_add_pidx[i]].data()))));
        }
        _mm256_store_si256(reinterpret_cast<__m256i*>(dst.psqt_black.data()), vb);
#else
        for (size_t i = 0; i < wn_r_psqt; ++i) psqt_sub_feat(w_psqt_delta, params_->psqt_weights[w_rem_pidx[i]].data());
        for (size_t i = 0; i < wn_a_psqt; ++i) psqt_add_feat(w_psqt_delta, params_->psqt_weights[w_add_pidx[i]].data());
        for (size_t i = 0; i < bn_r_psqt; ++i) psqt_sub_feat(b_psqt_delta, params_->psqt_weights[b_rem_pidx[i]].data());
        for (size_t i = 0; i < bn_a_psqt; ++i) psqt_add_feat(b_psqt_delta, params_->psqt_weights[b_add_pidx[i]].data());
        for (size_t b = 0; b < kNumOutputBuckets; ++b) {
            dst.psqt_white[b] = src.psqt_white[b] + w_psqt_delta[b];
            dst.psqt_black[b] = src.psqt_black[b] + b_psqt_delta[b];
        }
#endif

        fused_update_mixed(src.white.data(), dst.white.data(), nullptr,
            w_rem_psq, wn_rp, w_add_psq, wn_ap,
            w_rem_aux, wn_ra, w_add_aux, wn_aa);
        fused_update_mixed(src.black.data(), dst.black.data(), nullptr,
            b_rem_psq, bn_rp, b_add_psq, bn_ap,
            b_rem_aux, bn_ra, b_add_aux, bn_aa);
    }

    void update_on_make_move(const Position& pos_after_move, const DirtyFeatures& df, Accumulator& acc) const noexcept {
        if (!acc.computed_white) {
            refresh_perspective(pos_after_move, Color::White, acc);
        } else if (df.white_king_moved) {
            const Bitboard wk_bb = pos_after_move.pieces(Color::White, PieceType::King);
            if (wk_bb.empty() || king_bucket_changed(Color::White, acc.white_king_sq, wk_bb.lsb())) {
                refresh_perspective(pos_after_move, Color::White, acc);
            } else {
                apply_delta_perspective(Color::White, acc.white_king_sq, acc.white_bucket, df, acc.white, acc.white, acc.psqt_white, acc.psqt_white, false);
                acc.white_king_sq = wk_bb.lsb();
            }
        } else {
            apply_delta_perspective(Color::White, acc.white_king_sq, acc.white_bucket, df, acc.white, acc.white, acc.psqt_white, acc.psqt_white, false);
        }

        if (!acc.computed_black) {
            refresh_perspective(pos_after_move, Color::Black, acc);
        } else if (df.black_king_moved) {
            const Bitboard bk_bb = pos_after_move.pieces(Color::Black, PieceType::King);
            if (bk_bb.empty() || king_bucket_changed(Color::Black, acc.black_king_sq, bk_bb.lsb())) {
                refresh_perspective(pos_after_move, Color::Black, acc);
            } else {
                apply_delta_perspective(Color::Black, acc.black_king_sq, acc.black_bucket, df, acc.black, acc.black, acc.psqt_black, acc.psqt_black, false);
                acc.black_king_sq = bk_bb.lsb();
            }
        } else {
            apply_delta_perspective(Color::Black, acc.black_king_sq, acc.black_bucket, df, acc.black, acc.black, acc.psqt_black, acc.psqt_black, false);
        }
    }

    void update_on_make_move(
        const Position& pos_after_move, const DirtyFeatures& df,
        const Accumulator& parent, Accumulator& child, FinnyTable* ft = nullptr) const noexcept
    {
        if (!parent.computed_white) {
            refresh_perspective(pos_after_move, Color::White, child, ft);
        } else if (df.white_king_moved) {
            const Bitboard wk_bb = pos_after_move.pieces(Color::White, PieceType::King);
            if (wk_bb.empty() || king_bucket_changed(Color::White, parent.white_king_sq, wk_bb.lsb())) {
                refresh_perspective(pos_after_move, Color::White, child, ft);
            } else {
                child.white_king_sq  = wk_bb.lsb();
                child.white_bucket   = parent.white_bucket;
                child.computed_white = true;
                apply_delta_perspective(Color::White, parent.white_king_sq, parent.white_bucket, df, parent.white, child.white, parent.psqt_white, child.psqt_white, false);
            }
        } else {
            child.white_king_sq  = parent.white_king_sq;
            child.white_bucket   = parent.white_bucket;
            child.computed_white = true;
            apply_delta_perspective(Color::White, parent.white_king_sq, parent.white_bucket, df, parent.white, child.white, parent.psqt_white, child.psqt_white, false);
        }

        if (!parent.computed_black) {
            refresh_perspective(pos_after_move, Color::Black, child, ft);
        } else if (df.black_king_moved) {
            const Bitboard bk_bb = pos_after_move.pieces(Color::Black, PieceType::King);
            if (bk_bb.empty() || king_bucket_changed(Color::Black, parent.black_king_sq, bk_bb.lsb())) {
                refresh_perspective(pos_after_move, Color::Black, child, ft);
            } else {
                child.black_king_sq  = bk_bb.lsb();
                child.black_bucket   = parent.black_bucket;
                child.computed_black = true;
                apply_delta_perspective(Color::Black, parent.black_king_sq, parent.black_bucket, df, parent.black, child.black, parent.psqt_black, child.psqt_black, false);
            }
        } else {
            child.black_king_sq  = parent.black_king_sq;
            child.black_bucket   = parent.black_bucket;
            child.computed_black = true;
            apply_delta_perspective(Color::Black, parent.black_king_sq, parent.black_bucket, df, parent.black, child.black, parent.psqt_black, child.psqt_black, false);
        }
    }

    void update_on_undo_move(const Position& pos_after_undo, const DirtyFeatures& df, Accumulator& acc) const noexcept {
        if (!acc.computed_white) {
            refresh_perspective(pos_after_undo, Color::White, acc);
        } else if (df.white_king_moved) {
            const Bitboard wk_bb = pos_after_undo.pieces(Color::White, PieceType::King);
            if (wk_bb.empty() || king_bucket_changed(Color::White, acc.white_king_sq, wk_bb.lsb())) {
                refresh_perspective(pos_after_undo, Color::White, acc);
            } else {
                apply_delta_perspective(Color::White, acc.white_king_sq, acc.white_bucket, df, acc.white, acc.white, acc.psqt_white, acc.psqt_white, true);
                acc.white_king_sq = wk_bb.lsb();
            }
        } else {
            apply_delta_perspective(Color::White, acc.white_king_sq, acc.white_bucket, df, acc.white, acc.white, acc.psqt_white, acc.psqt_white, true);
        }

        if (!acc.computed_black) {
            refresh_perspective(pos_after_undo, Color::Black, acc);
        } else if (df.black_king_moved) {
            const Bitboard bk_bb = pos_after_undo.pieces(Color::Black, PieceType::King);
            if (bk_bb.empty() || king_bucket_changed(Color::Black, acc.black_king_sq, bk_bb.lsb())) {
                refresh_perspective(pos_after_undo, Color::Black, acc);
            } else {
                apply_delta_perspective(Color::Black, acc.black_king_sq, acc.black_bucket, df, acc.black, acc.black, acc.psqt_black, acc.psqt_black, true);
                acc.black_king_sq = bk_bb.lsb();
            }
        } else {
            apply_delta_perspective(Color::Black, acc.black_king_sq, acc.black_bucket, df, acc.black, acc.black, acc.psqt_black, acc.psqt_black, true);
        }
    }

    void make_move_with_nnue(Position& pos, Move m, StateInfo& st, Accumulator& acc) const {
        const Color us    = pos.side_to_move();
        const Piece moved = pos.piece_on(m.from_sq());
        pos.make_move(m, st);
        const DirtyFeatures df = extract_dirty_features(pos, us, moved, m, st);
        update_on_make_move(pos, df, acc);
    }

    void undo_move_with_nnue(Position& pos, Move m, const StateInfo& st, Accumulator& acc) const noexcept {
        const Color us = ~pos.side_to_move();
        const Piece moved_before = m.is_castling()
            ? make_piece(us, PieceType::King)
            : (m.is_promotion() ? make_piece(us, PieceType::Pawn) : pos.piece_on(m.to_sq()));
        const DirtyFeatures df = extract_dirty_features(pos, us, moved_before, m, st);
        pos.undo_move(m, st);
        update_on_undo_move(pos, df, acc);
    }

    // Forward Inference: Dual-Perspective CReLU Pairwise + Input-PSQT + NNZ-Sparse L1/L2/L3
    [[nodiscard]] int evaluate_raw_no_scale(const Position& pos, Accumulator& acc) const noexcept {
        if (!acc.computed_white) refresh_perspective(pos, Color::White, acc);
        if (!acc.computed_black) refresh_perspective(pos, Color::Black, acc);

        const Color us   = pos.side_to_move();
        const Color them = ~us;
        const int16_t* us_acc   = acc[us].data();
        const int16_t* them_acc = acc[them].data();
        const size_t ob = static_cast<size_t>(select_output_bucket(pos.occupancy().popcount()));

        alignas(64) uint8_t ft_u8[kL1In];

        // 1. Dual-perspective CReLU Pairwise -> ft_u8[1024] in [0..126] + branchless LUT NNZ index extraction
#if defined(__AVX2__)
        struct alignas(64) NnzLutTable {
            std::array<std::array<uint16_t, 8>, 256> entries{};
            constexpr NnzLutTable() noexcept {
                for (uint32_t m = 0; m < 256U; ++m) {
                    size_t idx = 0;
                    for (uint16_t b = 0; b < 8U; ++b) {
                        if ((m & (1U << b)) != 0U) {
                            entries[m][idx++] = b;
                        }
                    }
                }
            }
        };
        static constexpr NnzLutTable kNnzLut{};

        alignas(64) uint16_t nnz_idx[kL1Blocks4 + 8];
        size_t nnz_cnt = 0;
        const __m256i v_zero  = _mm256_setzero_si256();
        const __m256i v_qa    = _mm256_set1_epi16(static_cast<int16_t>(kQA));
        const __m128i v_step8 = _mm_set1_epi16(8);

        auto pairwise_half_avx2 = [&](const int16_t* src, uint8_t* dst, int16_t start_blk) noexcept {
            __m128i v_base = _mm_set1_epi16(start_blk);
            for (size_t i = 0; i < kFtPairDims; i += 32) {
                __m256i a0 = _mm256_min_epi16(_mm256_max_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i)),                    v_zero), v_qa);
                __m256i b0 = _mm256_min_epi16(_mm256_max_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + kFtPairDims)),      v_zero), v_qa);
                __m256i a1 = _mm256_min_epi16(_mm256_max_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + 16)),               v_zero), v_qa);
                __m256i b1 = _mm256_min_epi16(_mm256_max_epi16(_mm256_load_si256(reinterpret_cast<const __m256i*>(src + i + kFtPairDims + 16)), v_zero), v_qa);
                // (a * b) >> 9 == mulhi_epi16(a << 7, b) for a, b in [0..254] (max 126, bit 31 always 0)
                __m256i prod0 = _mm256_mulhi_epi16(_mm256_slli_epi16(a0, 7), b0);
                __m256i prod1 = _mm256_mulhi_epi16(_mm256_slli_epi16(a1, 7), b1);

                // Load-time FT permutation is 32-aligned and identical on [0..511] and [512..1023],
                // so packus_epi16 outputs linear [0..31] without vpermq.
                const __m256i p8 = _mm256_packus_epi16(prod0, prod1);
                _mm256_store_si256(reinterpret_cast<__m256i*>(dst + i), p8);

                const uint32_t mask = static_cast<uint32_t>(_mm256_movemask_ps(_mm256_castsi256_ps(_mm256_cmpgt_epi32(p8, v_zero))));
                const __m128i lut = _mm_load_si128(reinterpret_cast<const __m128i*>(kNnzLut.entries[mask].data()));
                _mm_storeu_si128(reinterpret_cast<__m128i*>(nnz_idx + nnz_cnt), _mm_add_epi16(lut, v_base));
                nnz_cnt += static_cast<size_t>(__builtin_popcount(mask));
                v_base = _mm_add_epi16(v_base, v_step8);
            }
        };

        pairwise_half_avx2(us_acc,   ft_u8,               0);
        pairwise_half_avx2(them_acc, ft_u8 + kFtPairDims, static_cast<int16_t>(kL1Blocks4 / 2));

        // 2. NNZ-Sparse L1: 1024 (u8) -> 32 (i32) -> CReLU(32) || SCReLU(32) = 64 (f32)
        // Dual-block 2x unrolled 8-YMM accumulators over compact branchless nnz_idx array.
        const __m256i ones16 = _mm256_set1_epi16(1);
        __m256i l1_a0 = v_zero, l1_a1 = v_zero, l1_a2 = v_zero, l1_a3 = v_zero;
        __m256i l1_b0 = v_zero, l1_b1 = v_zero, l1_b2 = v_zero, l1_b3 = v_zero;

        const auto& l1_blk_table = params_->l1_weights_packed[ob];
        const auto* ft_u32 = reinterpret_cast<const int32_t*>(ft_u8);
        size_t k = 0;
        for (; k + 1 < nnz_cnt; k += 2) {
            const size_t blk0 = nnz_idx[k];
            const size_t blk1 = nnz_idx[k + 1];
            const __m256i in0 = _mm256_set1_epi32(ft_u32[blk0]);
            const __m256i in1 = _mm256_set1_epi32(ft_u32[blk1]);
            const int8_t* w0  = l1_blk_table[blk0].data();
            const int8_t* w1  = l1_blk_table[blk1].data();
            l1_a0 = _mm256_add_epi32(l1_a0, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0))),      ones16));
            l1_b0 = _mm256_add_epi32(l1_b0, _mm256_madd_epi16(_mm256_maddubs_epi16(in1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w1))),      ones16));
            l1_a1 = _mm256_add_epi32(l1_a1, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 32))), ones16));
            l1_b1 = _mm256_add_epi32(l1_b1, _mm256_madd_epi16(_mm256_maddubs_epi16(in1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w1 + 32))), ones16));
            l1_a2 = _mm256_add_epi32(l1_a2, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 64))), ones16));
            l1_b2 = _mm256_add_epi32(l1_b2, _mm256_madd_epi16(_mm256_maddubs_epi16(in1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w1 + 64))), ones16));
            l1_a3 = _mm256_add_epi32(l1_a3, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 96))), ones16));
            l1_b3 = _mm256_add_epi32(l1_b3, _mm256_madd_epi16(_mm256_maddubs_epi16(in1, _mm256_load_si256(reinterpret_cast<const __m256i*>(w1 + 96))), ones16));
        }
        if (k < nnz_cnt) {
            const size_t blk0 = nnz_idx[k];
            const __m256i in0 = _mm256_set1_epi32(ft_u32[blk0]);
            const int8_t* w0  = l1_blk_table[blk0].data();
            l1_a0 = _mm256_add_epi32(l1_a0, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0))),      ones16));
            l1_a1 = _mm256_add_epi32(l1_a1, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 32))), ones16));
            l1_a2 = _mm256_add_epi32(l1_a2, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 64))), ones16));
            l1_a3 = _mm256_add_epi32(l1_a3, _mm256_madd_epi16(_mm256_maddubs_epi16(in0, _mm256_load_si256(reinterpret_cast<const __m256i*>(w0 + 96))), ones16));
        }
        const __m256i l1_acc0 = _mm256_add_epi32(l1_a0, l1_b0);
        const __m256i l1_acc1 = _mm256_add_epi32(l1_a1, l1_b1);
        const __m256i l1_acc2 = _mm256_add_epi32(l1_a2, l1_b2);
        const __m256i l1_acc3 = _mm256_add_epi32(l1_a3, l1_b3);

        alignas(64) float l1_c[kL2Size];
        const __m256 v_deq  = _mm256_set1_ps(kHeadDequant);
        const __m256 v_f0   = _mm256_setzero_ps();
        const __m256 v_f1   = _mm256_set1_ps(1.0f);
        const float* l1_b   = params_->l1_biases[ob].data();

        auto finish_l1_8 = [&](__m256i acc_i, size_t off) noexcept -> uint32_t {
            __m256 pre = _mm256_fmadd_ps(_mm256_cvtepi32_ps(acc_i), v_deq, _mm256_load_ps(l1_b + off));
            __m256 c   = _mm256_min_ps(_mm256_max_ps(pre, v_f0), v_f1);
            _mm256_store_ps(l1_c + off, c);
            return static_cast<uint32_t>(_mm256_movemask_ps(_mm256_cmp_ps(c, v_f0, _CMP_GT_OQ)));
        };
        uint32_t act_mask = finish_l1_8(l1_acc0, 0)
                          | (finish_l1_8(l1_acc1, 8)  << 8U)
                          | (finish_l1_8(l1_acc2, 16) << 16U)
                          | (finish_l1_8(l1_acc3, 24) << 24U);

        // 3. Bitmask-iterated contiguous paired L2 (64 -> 32) + vectorized L3 (32 -> 1) in 4 YMM registers
        const float* l2_b = params_->l2_biases[ob].data();
        __m256 z2_0 = _mm256_load_ps(l2_b + 0);
        __m256 z2_1 = _mm256_load_ps(l2_b + 8);
        __m256 z2_2 = _mm256_load_ps(l2_b + 16);
        __m256 z2_3 = _mm256_load_ps(l2_b + 24);

        const auto& l2_p = params_->l2_weights_packed[ob];
        while (act_mask != 0U) {
            const size_t i = static_cast<size_t>(__builtin_ctz(act_mask));
            act_mask &= act_mask - 1U;
            const __m256 vc = _mm256_broadcast_ss(l1_c + i);
            const __m256 vs = _mm256_mul_ps(vc, vc);
            const float* w  = l2_p[i].data();
            z2_0 = _mm256_fmadd_ps(vc, _mm256_load_ps(w + 0),  z2_0);
            z2_1 = _mm256_fmadd_ps(vc, _mm256_load_ps(w + 8),  z2_1);
            z2_2 = _mm256_fmadd_ps(vc, _mm256_load_ps(w + 16), z2_2);
            z2_3 = _mm256_fmadd_ps(vc, _mm256_load_ps(w + 24), z2_3);
            z2_0 = _mm256_fmadd_ps(vs, _mm256_load_ps(w + 32), z2_0);
            z2_1 = _mm256_fmadd_ps(vs, _mm256_load_ps(w + 40), z2_1);
            z2_2 = _mm256_fmadd_ps(vs, _mm256_load_ps(w + 48), z2_2);
            z2_3 = _mm256_fmadd_ps(vs, _mm256_load_ps(w + 56), z2_3);
        }

        z2_0 = _mm256_min_ps(_mm256_max_ps(z2_0, v_f0), v_f1);
        z2_1 = _mm256_min_ps(_mm256_max_ps(z2_1, v_f0), v_f1);
        z2_2 = _mm256_min_ps(_mm256_max_ps(z2_2, v_f0), v_f1);
        z2_3 = _mm256_min_ps(_mm256_max_ps(z2_3, v_f0), v_f1);

        const float* l3_w = params_->l3_weights[ob].data();
        __m256 d_sum = _mm256_mul_ps(_mm256_mul_ps(z2_0, z2_0), _mm256_load_ps(l3_w + 0));
        d_sum = _mm256_fmadd_ps(_mm256_mul_ps(z2_1, z2_1), _mm256_load_ps(l3_w + 8),  d_sum);
        d_sum = _mm256_fmadd_ps(_mm256_mul_ps(z2_2, z2_2), _mm256_load_ps(l3_w + 16), d_sum);
        d_sum = _mm256_fmadd_ps(_mm256_mul_ps(z2_3, z2_3), _mm256_load_ps(l3_w + 24), d_sum);
        __m128 h4 = _mm_add_ps(_mm256_castps256_ps128(d_sum), _mm256_extractf128_ps(d_sum, 1));
        __m128 h2 = _mm_add_ps(h4, _mm_movehl_ps(h4, h4));
        __m128 h1 = _mm_add_ss(h2, _mm_shuffle_ps(h2, h2, 1));
        const float deep_val = params_->l3_biases[ob] + _mm_cvtss_f32(h1);
#else
        for (size_t i = 0; i < kFtPairDims; ++i) {
            const int32_t sa = std::clamp<int32_t>(us_acc[i], 0, kQA);
            const int32_t sb = std::clamp<int32_t>(us_acc[i + kFtPairDims], 0, kQA);
            ft_u8[i] = static_cast<uint8_t>((sa * sb) >> kFtShift);

            const int32_t na = std::clamp<int32_t>(them_acc[i], 0, kQA);
            const int32_t nb = std::clamp<int32_t>(them_acc[i + kFtPairDims], 0, kQA);
            ft_u8[kFtPairDims + i] = static_cast<uint8_t>((na * nb) >> kFtShift);
        }

        alignas(64) float l1_act[kL2ActSize];
        for (size_t o = 0; o < kL2Size; ++o) {
            const int8_t* w1 = params_->l1_weights_raw[ob][o].data();
            int32_t acc_i = 0;
            for (size_t i = 0; i < kL1In; ++i) {
                acc_i += static_cast<int32_t>(ft_u8[i]) * static_cast<int32_t>(w1[i]);
            }
            const float pre = static_cast<float>(acc_i) * kHeadDequant + params_->l1_biases[ob][o];
            const float c = std::clamp(pre, 0.0f, 1.0f);
            l1_act[o] = c;
            l1_act[kL2Size + o] = c * c;
        }

        float deep_val = params_->l3_biases[ob];
        for (size_t o = 0; o < kL3Size; ++o) {
            const float* w2 = params_->l2_weights[ob][o].data();
            float pre = params_->l2_biases[ob][o];
            for (size_t i = 0; i < kL2ActSize; ++i) {
                pre += l1_act[i] * w2[i];
            }
            const float c = std::clamp(pre, 0.0f, 1.0f);
            deep_val += (c * c) * params_->l3_weights[ob][o];
        }
#endif

        const float psqt_val  = static_cast<float>(acc.psqt(us)[ob] - acc.psqt(them)[ob]) * kPsqtDequant;
        const float total_val = psqt_val + deep_val;
        const double scaled   = static_cast<double>(total_val * static_cast<float>(kEvalScale));
        return static_cast<int>(scaled + (scaled >= 0.0 ? 0.5 : -0.5));
    }

    [[nodiscard]] int evaluate(const Position& pos, Accumulator& acc) const noexcept {
        int cp = evaluate_raw_no_scale(pos, acc);
        const int scale = calculate_endgame_scale_factor(pos);
        if (scale < 64) {
            cp = (cp * scale) / 64;
        }
        return cp;
    }

    [[nodiscard]] const NetworkParameters& parameters() const noexcept { return *params_; }
    [[nodiscard]] bool is_network_loaded() const noexcept { return network_loaded_; }

    [[nodiscard]] std::shared_ptr<Evaluator> clone() const {
        auto copy = std::make_shared<Evaluator>();
        *copy->params_        = *params_;
        copy->network_loaded_ = network_loaded_;
        copy->network_id_     = network_id_;
        return copy;
    }

private:
    std::unique_ptr<NetworkParameters> params_;
    bool                               network_loaded_ = false;
    uint64_t                           network_id_ = 1ULL;
};

} // namespace valkyrie::nnue

// 5. Standalone NNUE Self-Test Entry Point (-DVALKYRIE_STAGE3_MAIN)
#ifdef VALKYRIE_STAGE3_MAIN
#include <cstdio>
#include <cstdlib>
#include <filesystem>

int main(int argc, char* argv[]) {
    using namespace valkyrie;

    auto require = [](bool cond, const char* msg) {
        if (!cond) {
            std::cerr << "[FAIL] " << msg << "\n";
            std::exit(1);
        }
    };

    auto scalar_eval_ref = [](const nnue::Evaluator& ev, const Position& p, const nnue::Accumulator& a, bool with_scale) -> int {
        const Color us = p.side_to_move();
        const auto& u_acc = a[us];
        const auto& t_acc = a[~us];
        const size_t ob = static_cast<size_t>(nnue::select_output_bucket(p.occupancy().popcount()));
        const auto& prm = ev.parameters();

        uint8_t ft_u8[nnue::kL1In];
        for (size_t i = 0; i < nnue::kFtPairDims; ++i) {
#if defined(__AVX2__)
            const size_t pi = (i & ~31ULL) | ((i & 16ULL) >> 1U) | ((i & 8ULL) << 1U) | (i & 7ULL);
#else
            const size_t pi = i;
#endif
            const int32_t sa = std::clamp<int32_t>(u_acc[pi], 0, nnue::kQA);
            const int32_t sb = std::clamp<int32_t>(u_acc[pi + nnue::kFtPairDims], 0, nnue::kQA);
            ft_u8[i] = static_cast<uint8_t>((sa * sb) >> nnue::kFtShift);

            const int32_t na = std::clamp<int32_t>(t_acc[pi], 0, nnue::kQA);
            const int32_t nb = std::clamp<int32_t>(t_acc[pi + nnue::kFtPairDims], 0, nnue::kQA);
            ft_u8[nnue::kFtPairDims + i] = static_cast<uint8_t>((na * nb) >> nnue::kFtShift);
        }

        const float psqt_val = static_cast<float>(a.psqt(us)[ob] - a.psqt(~us)[ob]) * nnue::kPsqtDequant;

        float l1_act[nnue::kL2ActSize];
        for (size_t o = 0; o < nnue::kL2Size; ++o) {
            int32_t acc_i = 0;
            for (size_t i = 0; i < nnue::kL1In; ++i) {
                acc_i += static_cast<int32_t>(ft_u8[i]) * static_cast<int32_t>(prm.l1_weights_raw[ob][o][i]);
            }
            const float pre = static_cast<float>(acc_i) * nnue::kHeadDequant + prm.l1_biases[ob][o];
            const float c = std::clamp(pre, 0.0f, 1.0f);
            l1_act[o] = c;
            l1_act[nnue::kL2Size + o] = c * c;
        }

        float deep_val = prm.l3_biases[ob];
        for (size_t o = 0; o < nnue::kL3Size; ++o) {
            float pre = prm.l2_biases[ob][o];
            for (size_t i = 0; i < nnue::kL2ActSize; ++i) {
                pre += l1_act[i] * prm.l2_weights[ob][o][i];
            }
            const float c = std::clamp(pre, 0.0f, 1.0f);
            deep_val += (c * c) * prm.l3_weights[ob][o];
        }

        int cp = static_cast<int>(std::lround((psqt_val + deep_val) * static_cast<float>(nnue::kEvalScale)));
        if (with_scale) {
            const int sc = nnue::calculate_endgame_scale_factor(p);
            if (sc < 64) cp = (cp * sc) / 64;
        }
        return cp;
    };

    if (argc >= 4 && std::string_view(argv[1]) == "--eval-fen") {
        nnue::Evaluator ev;
        require(ev.load_network(argv[2]), "eval-fen load_network failed");
        Position fp;
        require(fp.set_from_fen(argv[3]), "eval-fen FEN parse failed");
        nnue::Accumulator a{};
        ev.refresh_accumulator(fp, a, nullptr);
        const int simd_raw   = ev.evaluate_raw_no_scale(fp, a);
        const int scalar_raw = scalar_eval_ref(ev, fp, a, false);
        std::cout << "simd=" << simd_raw << " scalar=" << scalar_raw << " diff=" << std::abs(simd_raw - scalar_raw) << "\n";
        return 0;
    }

    if (argc >= 3 && std::string_view(argv[1]) == "--dump-features") {
        const bool is_960 = (argc >= 4 && std::string_view(argv[3]) == "960");
        Position fp;
        require(fp.set_from_fen(argv[2], is_960), "dump-features FEN parse failed");
        const Color stm = fp.side_to_move();
        const Color ntm = ~stm;
        std::vector<int> stm_feats, ntm_feats;
        nnue::extract_active_features(fp, stm, stm_feats);
        nnue::extract_active_features(fp, ntm, ntm_feats);
        std::sort(stm_feats.begin(), stm_feats.end());
        std::sort(ntm_feats.begin(), ntm_feats.end());
        std::cout << "STM:";
        for (int idx : stm_feats) std::cout << ' ' << idx;
        std::cout << "\nNTM:";
        for (int idx : ntm_feats) std::cout << ' ' << idx;
        std::cout << "\n";
        return 0;
    }

    std::cout << "=== SparkFish 4.1 Beta Deep FullThreats NNUE Self-Test ===\n";
    std::cout << "Raw Size    : " << nnue::kRawFileSize << " bytes ("
              << (static_cast<double>(nnue::kRawFileSize) / (1024.0 * 1024.0)) << " MiB)\n";

    nnue::Evaluator evaluator;

    // 1. Save / Load round-trip
    const bool use_temp = (argc <= 1);
    const std::string net_path = use_temp
        ? (std::filesystem::temp_directory_path() / "sparkfish_42_ft_test.nnue").string()
        : std::string(argv[1]);
    if (use_temp) require(evaluator.save_network(net_path), "save_network failed");
    require(evaluator.load_network(net_path), "load_network failed");
    if (use_temp) {
        std::error_code ec;
        std::filesystem::remove(net_path, ec);
    }
    std::cout << "[PASS] save_network / load_network (" << nnue::kRawFileSize << " B) verified\n";

    // 2. Startpos + 1. e4 e5 incremental & undo + AVX2 vs scalar parity
    Position pos;
    require(pos.set_from_fen(Position::kStartFEN), "startpos FEN parse failed");
    nnue::Accumulator acc{};
    evaluator.refresh_accumulator(pos, acc);
    const int start_cp = evaluator.evaluate(pos, acc);
    require(std::abs(start_cp - scalar_eval_ref(evaluator, pos, acc, true)) <= 1, "SIMD vs scalar mismatch on startpos");
    std::cout << "[PASS] Startpos eval = " << start_cp << " (SIMD == scalar)\n";

    StateInfo st1{}, st2{};
    const Move m1(Square::e2, Square::e4, MoveFlag::DoublePawnPush);
    const Move m2(Square::e7, Square::e5, MoveFlag::DoublePawnPush);
    evaluator.make_move_with_nnue(pos, m1, st1, acc);
    evaluator.make_move_with_nnue(pos, m2, st2, acc);
    nnue::Accumulator scratch{};
    evaluator.refresh_accumulator(pos, scratch);
    require(acc.white == scratch.white && acc.black == scratch.black, "1.e4 e5 incremental != full refresh");
    evaluator.undo_move_with_nnue(pos, m2, st2, acc);
    evaluator.undo_move_with_nnue(pos, m1, st1, acc);
    require(evaluator.evaluate(pos, acc) == start_cp, "undo did not restore startpos score");
    std::cout << "[PASS] 1. e4 e5 incremental make/undo == full refresh\n";

    // 3. Exhaustive 1-ply legal move sweep across tactical FENs
    {
        struct TestCase { const char* name; const char* fen; bool chess960; };
        constexpr TestCase kCases[] = {
            {"kiwipete", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", false},
            {"en_passant_discovered_ray", "4k3/8/8/1r1pP2N/2b5/8/4Q3/R3K2R w KQ d6 0 1", false},
            {"promotions_and_recaptures", "1n1r2k1/2P3P1/8/1b3q2/8/1B3Q2/2p3p1/1N1R2K1 w - - 0 1", false},
            {"discovered_blocking_crossfire", "r2q1rk1/1b2bppp/p2p1n2/1pp1n3/3NP3/1BN1BQ2/PPP2PPP/R3R1K1 w - - 0 1", false},
            {"pawn_chain_and_knights", "r1bqkb1r/pp1p1ppp/n4n2/2pPp3/2P1P3/2N2N2/PP3PPP/R1BQKB1R w KQkq c6 0 6", false},
            {"chess960_stay_and_swap", "1r1k3r/2q2n2/8/3b4/3B4/8/2Q2N2/1R1K2R1 w BGbg - 0 1", true},
            {"chess960_stay_g1h1", "4k2r/2q2n2/8/3b4/3B4/8/2Q2N2/4b1KR w Hh - 0 1", true},
            {"chess960_swap_f1g1", "4k2r/2q2n2/8/3b4/3B4/8/2Q2N2/3b1KR1 w Gh - 0 1", true},
        };

        nnue::FinnyTable ft{};
        size_t total_moves = 0;
        for (const auto& tc : kCases) {
            Position p;
            require(p.set_from_fen(tc.fen, tc.chess960), tc.name);
            nnue::Accumulator root_acc{}, root_ref{};
            evaluator.refresh_accumulator(p, root_acc, &ft);
            evaluator.refresh_accumulator(p, root_ref, nullptr);
            require(root_acc.white == root_ref.white && root_acc.black == root_ref.black, "root Finny != full");

            MoveList moves;
            generate_legal_moves(p, moves);
            for (Move m : moves) {
                const Color us = p.side_to_move();
                const Piece moved = p.piece_on(m.from_sq());
                StateInfo st{};
                p.make_move(m, st);
                const nnue::DirtyFeatures df = nnue::extract_dirty_features(p, us, moved, m, st);

                nnue::Accumulator child_acc{}, inplace_acc = root_acc, full_acc{};
                evaluator.update_on_make_move(p, df, root_acc, child_acc, &ft);
                evaluator.update_on_make_move(p, df, inplace_acc);
                evaluator.refresh_accumulator(p, full_acc, nullptr);

                if (df.white_king_moved && df.num_added == 1 &&
                    nnue::bullet_h_flip(Color::White, root_acc.white_king_sq) == nnue::bullet_h_flip(Color::White, df.added[0].sq))
                {
                    nnue::Accumulator hyb_acc{};
                    evaluator.refresh_perspective_hybrid(p, Color::White, root_acc, hyb_acc, df, &ft);
                    require(hyb_acc.white == full_acc.white && hyb_acc.psqt_white == full_acc.psqt_white, "hybrid white mismatch");
                }
                if (df.black_king_moved && df.num_added == 1 &&
                    nnue::bullet_h_flip(Color::Black, root_acc.black_king_sq) == nnue::bullet_h_flip(Color::Black, df.added[0].sq))
                {
                    nnue::Accumulator hyb_acc{};
                    evaluator.refresh_perspective_hybrid(p, Color::Black, root_acc, hyb_acc, df, &ft);
                    require(hyb_acc.black == full_acc.black && hyb_acc.psqt_black == full_acc.psqt_black, "hybrid black mismatch");
                }

                if (!(child_acc.white == full_acc.white && child_acc.black == full_acc.black)) {
                    std::cerr << "[FAIL] " << tc.name << " move=" << static_cast<int>(sq_index(m.from_sq()))
                              << "->" << static_cast<int>(sq_index(m.to_sq())) << " flag=" << static_cast<int>(m.flags())
                              << " child_acc mismatch (w=" << (child_acc.white == full_acc.white)
                              << " b=" << (child_acc.black == full_acc.black)
                              << " rem_thr=" << int(df.num_rem_threats) << " add_thr=" << int(df.num_add_threats)
                              << " pawns_chg=" << df.pawns_changed << ")\n";
                    std::exit(1);
                }
                require(inplace_acc.white == full_acc.white && inplace_acc.black == full_acc.black, tc.name);
                const int simd_v = evaluator.evaluate(p, child_acc);
                const int ref_v  = evaluator.evaluate(p, full_acc);
                const int sca_v  = scalar_eval_ref(evaluator, p, full_acc, true);
                require(simd_v == ref_v && std::abs(simd_v - sca_v) <= 1, tc.name);

                p.undo_move(m, st);
                evaluator.update_on_undo_move(p, df, inplace_acc);
                require(inplace_acc.white == root_ref.white && inplace_acc.black == root_ref.black, tc.name);
                ++total_moves;
            }
        }
        std::cout << "[PASS] Exhaustive 1-ply sweep (" << total_moves
                  << " legal moves incl. EP/promo/discovered/blocking/960): bit-exact\n";
    }

    // 4. 4-ply lazy accumulator catch-up simulation
    {
        Position p;
        require(p.set_from_fen("r2q1rk1/1b2bppp/p2p1n2/1pp1n3/3NP3/1BN1BQ2/PPP2PPP/R3R1K1 w - - 0 1"), "lazy FEN failed");
        nnue::FinnyTable ft{};
        nnue::Accumulator stack[5]{};
        nnue::DirtyFeatures dfs[4]{};
        StateInfo sts[4]{};

        evaluator.refresh_accumulator(p, stack[0], &ft);
        for (int ply = 0; ply < 4; ++ply) {
            MoveList leg;
            generate_legal_moves(p, leg);
            require(!leg.empty(), "lazy test had no legal moves");
            Move m = leg[leg.size() / 2];
            for (Move cand : leg) {
                if (piece_type(p.piece_on(cand.from_sq())) != PieceType::King) {
                    m = cand;
                    if (cand.is_capture()) break;
                }
            }
            const Color us = p.side_to_move();
            const Piece moved = p.piece_on(m.from_sq());
            p.make_move(m, sts[ply]);
            dfs[ply] = nnue::extract_dirty_features(p, us, moved, m, sts[ply]);
        }
        for (int ply = 0; ply < 4; ++ply) {
            evaluator.update_on_make_move(p, dfs[ply], stack[ply], stack[ply + 1], &ft);
        }
        nnue::Accumulator full_end{};
        evaluator.refresh_accumulator(p, full_end, nullptr);
        require(stack[4].white == full_end.white && stack[4].black == full_end.black, "4-ply lazy catch-up != full refresh");
        require(evaluator.evaluate(p, stack[4]) == evaluator.evaluate(p, full_end), "4-ply lazy catch-up score mismatch");
        std::cout << "[PASS] 4-ply lazy accumulator catch-up == full refresh\n";
    }

    std::cout << "=== All SparkFish 4.1 Beta Deep FullThreats NNUE Self-Tests Passed! ===\n";
    return 0;
}
#endif
