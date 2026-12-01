#include "test_common.h"
#include "test_allocator.h"

CAUTEST_CASE(allocator_callback_dispatch)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    struct test_allocator a;
    test_allocator_init(&a);
    uint8_t* p = cm_malloc(&a.api, 16);
    CAUTEST_ASSERT_NOT_NULL(p);
    memset(p, 0x5a, 16);
    uint8_t* q = cm_realloc(&a.api, p, 32);
    CAUTEST_ASSERT_NOT_NULL(q);
    for (unsigned i = 0; i < 16; ++i) CAUTEST_EXPECT_EQ_INT(0x5a, q[i]);
    cm_free(&a.api, q);
    CAUTEST_EXPECT_EQ_U32(0, a.live);
    CAUTEST_EXPECT_EQ_U32(0, a.invalid_frees);
    test_allocator_cleanup(&a);
}

CAUTEST_SUITE(cm_malloc,
    CAUTEST_CASE_ENTRY(allocator_callback_dispatch));
