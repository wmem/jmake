#include "test_common.h"
#include "cm_mem_pool.h"

CAUTEST_CASE(exhaustion_and_reuse)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { cm_list_t align;
        uint8_t bytes[128];
    } mem;
    cm_mem_pool_t pool;
    void* blocks[4];
    CAUTEST_EXPECT_EQ_INT(0, cm_mem_pool_init(&pool, mem.bytes, sizeof(mem.bytes), 32));
    CAUTEST_EXPECT_EQ_U32(4, pool.capacity);
    for (unsigned i = 0; i < 4; ++i) {
        blocks[i] = cm_mem_pool_malloc(&pool);
        CAUTEST_ASSERT_NOT_NULL(blocks[i]);
        CAUTEST_EXPECT_PTR_EQ(mem.bytes + 32 * i, blocks[i]);
        memset(blocks[i], (int)i, 32);
    }
    CAUTEST_EXPECT_NULL(cm_mem_pool_malloc(&pool));
    CAUTEST_EXPECT_EQ_U32(4, pool.count_max);
    CAUTEST_EXPECT_EQ_INT(0, cm_mem_pool_free(&pool, blocks[1]));
    CAUTEST_EXPECT_PTR_EQ(blocks[1], cm_mem_pool_malloc(&pool));
    for (unsigned i = 0; i < 4; ++i) cm_mem_pool_free(&pool, blocks[i]);
    CAUTEST_EXPECT_EQ_U32(0, pool.count);
    CAUTEST_EXPECT_EQ_U32(4, pool.count_max);
}

CAUTEST_CASE(small_elements_and_zero_capacity)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_list_t storage[3];
    cm_mem_pool_t pool;
    cm_mem_pool_init(&pool, storage, sizeof(storage), 1);
    CAUTEST_EXPECT_EQ_U32(3, pool.capacity);
    void* a = cm_mem_pool_malloc(&pool);
    void* b = cm_mem_pool_malloc(&pool);
    CAUTEST_EXPECT_PTR_EQ(&storage[0], a);
    CAUTEST_EXPECT_PTR_EQ(&storage[1], b);
    cm_mem_pool_free(&pool, a);
    cm_mem_pool_free(&pool, b);
    cm_mem_pool_init(&pool, storage, sizeof(cm_list_t) - 1, sizeof(cm_list_t));
    CAUTEST_EXPECT_EQ_U32(0, pool.capacity);
    CAUTEST_EXPECT_NULL(cm_mem_pool_malloc(&pool));
}

CAUTEST_SUITE(cm_mem_pool,
    CAUTEST_CASE_ENTRY(exhaustion_and_reuse),
    CAUTEST_CASE_ENTRY(small_elements_and_zero_capacity));
