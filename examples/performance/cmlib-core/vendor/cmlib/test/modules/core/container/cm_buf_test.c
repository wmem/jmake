#include "test_common.h"
#include "cm_buf.h"

CAUTEST_CASE(allocate_exact_capacity)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t mem[8];
    cm_buf_t buf;
    CAUTEST_EXPECT_EQ_INT(0, cm_buf_init(&buf, mem, sizeof(mem)));
    CAUTEST_EXPECT_PTR_EQ(mem, cm_buf_cur(&buf));
    CAUTEST_EXPECT_EQ_U32(8, cm_buf_remain(&buf));
    CAUTEST_EXPECT_PTR_EQ(mem, cm_buf_malloc(&buf, 3));
    CAUTEST_EXPECT_PTR_EQ(mem + 3, cm_buf_malloc(&buf, 5));
    CAUTEST_EXPECT_TRUE(cm_buf_full(&buf));
    CAUTEST_EXPECT_EQ_U32(0, cm_buf_remain(&buf));
    CAUTEST_EXPECT_NULL(cm_buf_malloc(&buf, 1));
    CAUTEST_EXPECT_EQ_U32(8, buf.has);
}

CAUTEST_CASE(add_used_is_atomic_on_failure)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t mem[8];
    cm_buf_t buf;
    cm_buf_init(&buf, mem, sizeof(mem));
    CAUTEST_EXPECT_EQ_INT(0, cm_buf_add_used(&buf, 3));
    CAUTEST_EXPECT_EQ_INT(-1, cm_buf_add_used(&buf, 6));
    CAUTEST_EXPECT_EQ_U32(3, buf.has);
    CAUTEST_EXPECT_PTR_EQ(mem + 3, cm_buf_cur(&buf));
    CAUTEST_EXPECT_EQ_INT(0, cm_buf_add_used(&buf, 0));
}

CAUTEST_CASE(aligned_allocation)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { uint64_t align;
        uint8_t data[48];
    } mem;
    cm_buf_t buf;
    cm_buf_init(&buf, mem.data + 1, 31);
    void* p = cm_buf_malloc_align(&buf, 8, 8);
    CAUTEST_ASSERT_NOT_NULL(p);
    CAUTEST_EXPECT_EQ_U64(0, (uintptr_t)p % 8);
    CAUTEST_EXPECT_PTR_EQ(mem.data + 8, p);
    CAUTEST_EXPECT_EQ_U32(15, buf.has);
    uint32_t used = buf.has;
    CAUTEST_EXPECT_NULL(cm_buf_malloc_align(&buf, 32, 8));
    CAUTEST_EXPECT_EQ_U32(used, buf.has);
}

CAUTEST_SUITE(cm_buf,
    CAUTEST_CASE_ENTRY(allocate_exact_capacity),
    CAUTEST_CASE_ENTRY(add_used_is_atomic_on_failure),
    CAUTEST_CASE_ENTRY(aligned_allocation));
