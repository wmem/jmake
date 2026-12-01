#include <stdlib.h>
#include <string.h>
#include "test_allocator.h"
static void* allocate(void* context, uint32_t size)
{
    struct test_allocator* a = context;
    ++a->attempts;
    if (a->fail_at == (int)a->attempts) return NULL;
    for (size_t i = 0; i < 128; ++i) {
        if (!a->blocks[i]) {
            void* p = malloc(size ? size : 1);
            if (p) {
                a->blocks[i] = p;
                ++a->live;
            }
            return p;
        }
    }
    return NULL;
}
static void deallocate(void* context, void* ptr)
{
    struct test_allocator* a = context;
    if (!ptr) return;
    for (size_t i = 0; i < 128; ++i) {
        if (a->blocks[i] == ptr) {
            free(ptr);
            a->blocks[i] = NULL;
            --a->live;
            return;
        }
    }
    ++a->invalid_frees;
}
static void* reallocate(void* context, void* ptr, uint32_t size)
{
    struct test_allocator* a = context;
    if (!ptr) return allocate(context, size);
    if (!size) {
        deallocate(context, ptr);
        return NULL;
    }
    for (size_t i = 0; i < 128; ++i) {
        if (a->blocks[i] == ptr) {
            ++a->attempts;
            if (a->fail_at == (int)a->attempts) return NULL;
            void* next = realloc(ptr, size);
            if (next) a->blocks[i] = next;
            return next;
        }
    }
    return NULL;
}
void test_allocator_init(struct test_allocator* a)
{
    memset(a, 0, sizeof(*a));
    a->fail_at = -1;
    a->api.pfn_malloc = allocate;
    a->api.pfn_realloc = reallocate;
    a->api.pfn_free = deallocate;
}
void test_allocator_cleanup(struct test_allocator* a)
{
    for (size_t i = 0; i < 128; ++i) {
        free(a->blocks[i]);
        a->blocks[i] = NULL;
    }
    a->live = 0;
}
