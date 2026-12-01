#include "test_common.h"
#include "cm_pack.h"

CAUTEST_CASE(chain_and_copy)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_pack_t a, b, c;
    uint8_t out[10];
    cm_pack_init(&a, "ab", 2);
    cm_pack_init(&b, "", 0);
    cm_pack_init(&c, "cdef", 4);
    CAUTEST_EXPECT_NULL(a.p_next);
    cm_pack_add(&a, &b);
    cm_pack_add(&a, &c);
    CAUTEST_EXPECT_EQ_U32(6, cm_pack_len(&a));
    memset(out, 0x5a, sizeof(out));
    /* Implementation returns bytes copied, despite the header's stale '0 OK' note. */
    CAUTEST_EXPECT_EQ_INT(6, cm_pack_cpy(&a, out, sizeof(out)));
    CAUTEST_EXPECT_MEMEQ("abcdef", out, 6);
    CAUTEST_EXPECT_EQ_INT(0x5a, out[6]);
}

CAUTEST_CASE(empty_and_short_buffer)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_pack_t a;
    uint8_t out[3] = {0x5a, 0x5a, 0x5a};
    CAUTEST_EXPECT_EQ_U32(0, cm_pack_len(NULL));
    CAUTEST_EXPECT_EQ_INT(0, cm_pack_cpy(NULL, out, 0));
    cm_pack_init(&a, "abcd", 4);
    CAUTEST_EXPECT_EQ_INT(-1, cm_pack_cpy(&a, out, 2));
    CAUTEST_EXPECT_EQ_INT(0x5a, out[0]);
    CAUTEST_EXPECT_EQ_INT(0x5a, out[2]);
}

CAUTEST_SUITE(cm_pack,
    CAUTEST_CASE_ENTRY(chain_and_copy),
    CAUTEST_CASE_ENTRY(empty_and_short_buffer));
