#include "test_common.h"
#include "cm_bitops.h"

CAUTEST_CASE(bit_and_field_macros)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint32_t value = 0;
    CM_BIT_SET(value, 31);
    CAUTEST_EXPECT_EQ_U32(UINT32_C(0x80000000), value);
    CM_BIT_TOGGLE(value, 31);
    CAUTEST_EXPECT_EQ_U32(0, value);
    CM_BIT_MODIFY(value, 4, 1);
    CAUTEST_EXPECT_EQ_INT(1, CM_BIT_GET(value, 4));
    CM_BIT_MODIFY(value, 4, 0);
    CAUTEST_EXPECT_EQ_INT(0, CM_BIT_GET(value, 4));
    value = 0xa5a5;
    CM_BITS_SET(value, 4, 4, 0x32);
    CAUTEST_EXPECT_EQ_U32(0xa525, value);
    CAUTEST_EXPECT_EQ_U32(2, CM_BITS_GET(value, 4, 4));
    CM_BIT_SET_MASK(value, 0xf0);
    CM_BIT_CLR_MASK(value, 0xf0);
    CAUTEST_EXPECT_EQ_U32(0xa505, value);
}

CAUTEST_CASE(bitmap_limits)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t bitmap[2] = {0, 0};
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_unused_min(bitmap, 0));
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_used_min(bitmap, 0));
    for (unsigned i = 0; i < 13; ++i) {
        CAUTEST_EXPECT_EQ_INT(i, cm_bitmap_unused_min(bitmap, 13));
        cm_bitmap_set(bitmap, i);
        CAUTEST_EXPECT_TRUE(cm_bitmap_contain(bitmap, i));
    }
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_unused_min(bitmap, 13));
    for (unsigned i = 0; i < 13; ++i) {
        CAUTEST_EXPECT_EQ_INT(i, cm_bitmap_used_min(bitmap, 13));
        cm_bitmap_clr(bitmap, i);
    }
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_used_min(bitmap, 13));
}

CAUTEST_CASE(bitmap_exact_byte_boundary)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t bitmap = 0xff;
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_unused_min(&bitmap, 8));
    bitmap = 0;
    CAUTEST_EXPECT_EQ_INT(-1, cm_bitmap_used_min(&bitmap, 8));
    for (unsigned n = 0; n <= 65; ++n) {
        CAUTEST_EXPECT_EQ_INT((n + 7) / 8, cm_bitmap_size(n));
    }
}

CAUTEST_CASE(alignment_and_wrapping_time)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_INT(8, CM_ALIGN_UP(5u, 4u));
    CAUTEST_EXPECT_EQ_INT(8, CM_ALIGN_DOWN(9u, 4u));
    CAUTEST_EXPECT_TRUE(CM_U32_TIMEOUT(UINT32_MAX - 5, 4u, 10u));
    CAUTEST_EXPECT_FALSE(CM_U32_TIMEOUT(UINT32_MAX - 5, 3u, 10u));
    CAUTEST_EXPECT_TRUE(CM_U32_OVER_TARGET(4u, UINT32_MAX - 5));
}

CAUTEST_SUITE(cm_bitops,
    CAUTEST_CASE_ENTRY(bit_and_field_macros),
    CAUTEST_CASE_ENTRY(bitmap_limits),
    CAUTEST_CASE_ENTRY(bitmap_exact_byte_boundary),
    CAUTEST_CASE_ENTRY(alignment_and_wrapping_time));
