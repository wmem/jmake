#include "test_common.h"
#include "cm_crc.h"

/* Polynomial shift-register oracle, independent of crc_table_create(). */
static uint32_t table_oracle(unsigned width, uint32_t poly, unsigned reflected, unsigned byte)
{
    uint32_t reg = 0, mask = width == 32 ? UINT32_MAX : (UINT32_C(1) << width) - 1;
    for (unsigned n = 0; n < 8; ++n) {
        unsigned bit = (byte >> (reflected ? n : 7 - n)) & 1;
        unsigned feedback = ((reg >> (width - 1)) & 1) ^ bit;
        reg = (reg << 1) & mask;
        if (feedback) reg ^= poly;
    }
    if (reflected) {
        uint32_t r = 0;
        for (unsigned n = 0; n < width; ++n) r |= ((reg >> n) & 1u) << (width - 1 - n);
        reg = r;
    } else if (width < 8) reg <<= 8 - width;
    return reg;
}
struct table_info { unsigned width; uint32_t poly; unsigned ref, storage; const void* table; };
static const struct table_info tables[] = {
    {4, 0x03u, 1, 8, cm_crctable4_03_ref},
    {5, 0x09u, 0, 8, cm_crctable5_09},
    {5, 0x15u, 1, 8, cm_crctable5_15_ref},
    {5, 0x05u, 1, 8, cm_crctable5_05_ref},
    {6, 0x03u, 1, 8, cm_crctable6_03_ref},
    {7, 0x09u, 0, 8, cm_crctable7_09},
    {8, 0x07u, 0, 8, cm_crctable8_07},
    {8, 0x07u, 1, 8, cm_crctable8_07_ref},
    {8, 0x31u, 1, 8, cm_crctable8_31_ref},
    {16, 0x8005u, 1, 16, cm_crctable16_8005_ref},
    {16, 0x1021u, 1, 16, cm_crctable16_1021_ref},
    {16, 0x1021u, 0, 16, cm_crctable16_1021},
    {16, 0x3d65u, 1, 16, cm_crctable16_3d65_ref},
    {32, 0x04c11db7u, 1, 32, cm_crctable32_04c11db7_ref},
    {32, 0x04c11db7u, 0, 32, cm_crctable32_04c11db7}
};

CAUTEST_CASE(all_15_tables_all_256_entries)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_U64(15, CM_ARRAY_COUNT(tables));
    for (unsigned t = 0; t < CM_ARRAY_COUNT(tables); ++t) {
        const struct table_info* v = &tables[t];
        for (unsigned i = 0; i < 256; ++i) {
            uint32_t actual = v->storage == 8 ? ((const uint8_t*)v->table)[i] :
                v->storage == 16 ? ((const uint16_t*)v->table)[i] : ((const uint32_t*)v->table)[i];
            CAUTEST_EXPECT_EQ_U32(table_oracle(v->width, v->poly, v->ref, i), actual);
        }
    }
}

CAUTEST_SUITE(cm_crctable,
    CAUTEST_CASE_ENTRY(all_15_tables_all_256_entries));
