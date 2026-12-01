#include "test_common.h"


CM_STATIC_ASSERT(sizeof(uint32_t) == 4, u32_width);
struct test_container { uint8_t tag; uint32_t member; };
static int called;
static void probe(void) { ++called; }
cm_unused_function(probe)

CAUTEST_CASE(arithmetic_alignment_and_container)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    int a[7];
    CAUTEST_EXPECT_EQ_INT(7, CM_ARRAY_COUNT(a));
    CAUTEST_EXPECT_EQ_INT(-3, CM_MIN(-3, 9));
    CAUTEST_EXPECT_EQ_INT(9, CM_MAX(-3, 9));
    for (size_t alignment = 1; alignment <= 64; alignment *= 2) {
        for (size_t value = 0; value < 129; ++value) {
            CAUTEST_EXPECT_EQ_U64((value / alignment) * alignment, CM_ALIGN_DOWN(value, alignment));
            CAUTEST_EXPECT_EQ_U64(((value + alignment - 1) / alignment) * alignment, CM_ALIGN_UP(value, alignment));
        }
    }
    struct test_container item = {0};
    CAUTEST_EXPECT_PTR_EQ(&item, CM_GET_POINTER_FROM_ELE(&item.member, struct test_container, member));
    probe_();
    CAUTEST_EXPECT_EQ_INT(1, called);
}

CAUTEST_CASE(deadlines_wrap_at_u32_boundary)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_TRUE(CM_U32_OVER_TARGET(100u, 100u));
    CAUTEST_EXPECT_FALSE(CM_U32_OVER_TARGET(99u, 100u));
    CAUTEST_EXPECT_TRUE(CM_U32_OVER_TARGET(3u, UINT32_MAX - 2));
    CAUTEST_EXPECT_FALSE(CM_U32_OVER_TARGET(UINT32_MAX - 2, 3u));
    CAUTEST_EXPECT_FALSE(CM_U32_TIMEOUT(UINT32_MAX - 4, 3u, 10u));
    CAUTEST_EXPECT_TRUE(CM_U32_TIMEOUT(UINT32_MAX - 4, 5u, 10u));
    CAUTEST_EXPECT_TRUE(CM_U32_TIMEOUT(10u, 10u, 0u));
}

CAUTEST_SUITE(cm_def,
    CAUTEST_CASE_ENTRY(arithmetic_alignment_and_container),
    CAUTEST_CASE_ENTRY(deadlines_wrap_at_u32_boundary));
