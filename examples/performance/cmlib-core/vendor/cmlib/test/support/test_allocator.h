#ifndef CMLIB_TEST_ALLOCATOR_H
#define CMLIB_TEST_ALLOCATOR_H
#include "cm_malloc.h"
struct test_allocator {
    cm_malloc_t api;
    void* blocks[128];
    unsigned attempts, live, invalid_frees;
    int fail_at;
    /* One-based allocation attempt; -1 disables injection. */
};
void test_allocator_init(struct test_allocator* allocator);
void test_allocator_cleanup(struct test_allocator* allocator);
#endif
