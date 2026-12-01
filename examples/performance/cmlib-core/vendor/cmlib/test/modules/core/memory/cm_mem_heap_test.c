#include "test_common.h"
#include "cm_mem_heap.h"

CAUTEST_CASE(allocation_alignment_and_coalescing)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { uintptr_t align;
        uint8_t bytes[8192];
    } mem;
    cm_mem_heap_t heap;
    void* blocks[32];
    CAUTEST_EXPECT_EQ_INT(0, cm_mem_heap_init(&heap, mem.bytes, sizeof(mem.bytes)));
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
    CAUTEST_EXPECT_NULL(cm_mem_heap_malloc(&heap, 0));
    CAUTEST_EXPECT_NULL(cm_mem_heap_malloc(&heap, UINT32_MAX));
    for (unsigned i = 0; i < 32; ++i) {
        blocks[i] = cm_mem_heap_malloc(&heap, i + 1);
        CAUTEST_ASSERT_NOT_NULL(blocks[i]);
        CAUTEST_EXPECT_EQ_U64(0, (uintptr_t)blocks[i] % sizeof(uintptr_t));
        memset(blocks[i], (int)i, i + 1);
    }
    for (unsigned i = 0; i < 32; i += 2) cm_mem_heap_free(&heap, blocks[i]);
    for (unsigned i = 1; i < 32; i += 2) {
        for (unsigned j = 0; j <= i; ++j) CAUTEST_EXPECT_EQ_INT(i, ((uint8_t*)blocks[i])[j]);
        cm_mem_heap_free(&heap, blocks[i]);
    }
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
    void* whole = cm_mem_heap_malloc(&heap, 7000);
    CAUTEST_ASSERT_NOT_NULL(whole);
    cm_mem_heap_free(&heap, whole);
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
}

CAUTEST_CASE(realloc_preserves_data)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { uintptr_t align;
        uint8_t bytes[4096];
    } mem;
    cm_mem_heap_t heap;
    cm_mem_heap_init(&heap, mem.bytes, sizeof(mem.bytes));
    uint8_t* p = cm_mem_heap_realloc(&heap, NULL, 64);
    CAUTEST_ASSERT_NOT_NULL(p);
    for (unsigned i = 0; i < 64; ++i) p[i] = (uint8_t)i;
    void* blocker = cm_mem_heap_malloc(&heap, 128);
    CAUTEST_ASSERT_NOT_NULL(blocker);
    uint8_t* q = cm_mem_heap_realloc(&heap, p, 512);
    CAUTEST_ASSERT_NOT_NULL(q);
    for (unsigned i = 0; i < 64; ++i) CAUTEST_EXPECT_EQ_INT(i, q[i]);
    p = cm_mem_heap_realloc(&heap, q, 24);
    CAUTEST_ASSERT_NOT_NULL(p);
    for (unsigned i = 0; i < 24; ++i) CAUTEST_EXPECT_EQ_INT(i, p[i]);
    CAUTEST_EXPECT_NULL(cm_mem_heap_realloc(&heap, p, UINT32_MAX));
    for (unsigned i = 0; i < 24; ++i) CAUTEST_EXPECT_EQ_INT(i, p[i]);
    CAUTEST_EXPECT_NULL(cm_mem_heap_realloc(&heap, p, 0));
    cm_mem_heap_free(&heap, blocker);
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
}

CAUTEST_CASE(exhaustion_leaves_live_blocks_unchanged)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { uintptr_t align;
        uint8_t bytes[1024];
    } mem;
    cm_mem_heap_t heap;
    void* ptrs[64];
    cm_mem_heap_init(&heap, mem.bytes, sizeof(mem.bytes));
    unsigned n = 0;
    while (n < 64 && (ptrs[n] = cm_mem_heap_malloc(&heap, 40)) != NULL) {
        memset(ptrs[n], (int)(n + 1), 40);
        ++n;
    }
    CAUTEST_ASSERT_TRUE(n > 0 && n < 64);
    uint32_t used = heap.used;
    CAUTEST_EXPECT_NULL(cm_mem_heap_malloc(&heap, 2048));
    CAUTEST_EXPECT_EQ_U32(used, heap.used);
    for (unsigned i = 0; i < n; ++i) {
        for (unsigned j = 0; j < 40; ++j) CAUTEST_EXPECT_EQ_INT(i + 1, ((uint8_t*)ptrs[i])[j]);
        cm_mem_heap_free(&heap, ptrs[i]);
    }
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
}

CAUTEST_CASE(deterministic_allocation_model)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    union { uintptr_t align;
        uint8_t bytes[16384];
    } mem;
    cm_mem_heap_t heap;
    struct slot { uint8_t* data;
        unsigned size;
        uint8_t tag;
    } slots[24] = {{0}};
    uint32_t seed = 0x4d454d;
    cm_mem_heap_init(&heap, mem.bytes, sizeof(mem.bytes));
    for (unsigned step = 0; step < 1500; ++step) {
        unsigned i = (test_random(&seed) >> 16) % 24;
        if (slots[i].data) {
            for (unsigned j = 0; j < slots[i].size; ++j) CAUTEST_ASSERT_EQ_INT(slots[i].tag, slots[i].data[j]);
            cm_mem_heap_free(&heap, slots[i].data);
            slots[i].data = NULL;
        } else {
            unsigned size = 1 + (test_random(&seed) >> 16) % 600;
            uint8_t* p = cm_mem_heap_malloc(&heap, size);
            if (p) {
                slots[i].data = p;
                slots[i].size = size;
                slots[i].tag = (uint8_t)(step % 251);
                memset(p, slots[i].tag, size);
            }
        }
        CAUTEST_ASSERT_TRUE(heap.used <= heap.size);
        CAUTEST_ASSERT_TRUE(heap.used_max >= heap.used);
    }
    for (unsigned i = 0; i < 24; ++i) {
        if (!slots[i].data) continue;
        for (unsigned j = 0; j < slots[i].size; ++j) CAUTEST_ASSERT_EQ_INT(slots[i].tag, slots[i].data[j]);
        cm_mem_heap_free(&heap, slots[i].data);
    }
    CAUTEST_EXPECT_EQ_U32(0, heap.used);
}

CAUTEST_SUITE(cm_mem_heap,
    CAUTEST_CASE_ENTRY(allocation_alignment_and_coalescing),
    CAUTEST_CASE_ENTRY(realloc_preserves_data),
    CAUTEST_CASE_ENTRY(exhaustion_leaves_live_blocks_unchanged),
    CAUTEST_CASE_ENTRY(deterministic_allocation_model));
