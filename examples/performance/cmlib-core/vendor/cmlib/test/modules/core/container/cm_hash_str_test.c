#include "test_common.h"
#include "cm_hash_str.h"
#include "test_allocator.h"

struct visit_state {
    unsigned count;
    int sum;
};
static void visit(const char* key, void* value, void* arg)
{
    struct visit_state* s = arg;
    (void)key;
    ++s->count;
    s->sum += *(int*)value;
}

CAUTEST_CASE(collision_replace_remove_and_clear)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    struct test_allocator a;
    test_allocator_init(&a);
    /* One bucket guarantees collisions instead of hoping random keys collide. */
    cm_hash_str_t* h = cm_hash_str_new(1, 64, &a.api);
    CAUTEST_ASSERT_NOT_NULL(h);
    int first = 1, second = 2, replacement = 3;
    void* old = NULL;
    CAUTEST_EXPECT_EQ_INT(0, cm_hash_str_set(h, &first, NULL, "key.%u", 1u));
    CAUTEST_EXPECT_EQ_INT(0, cm_hash_str_set(h, &second, NULL, "key.%u", 2u));
    CAUTEST_EXPECT_PTR_EQ(&first, cm_hash_str_get(h, "key.%u", 1u));
    CAUTEST_EXPECT_EQ_INT(0, cm_hash_str_set(h, &replacement, &old, "key.%u", 1u));
    CAUTEST_EXPECT_PTR_EQ(&first, old);
    CAUTEST_EXPECT_PTR_EQ(&replacement, cm_hash_str_get(h, "key.1"));
    struct visit_state state = {0};
    cm_hash_str_foreach(h, visit, &state);
    CAUTEST_EXPECT_EQ_INT(2, state.count);
    CAUTEST_EXPECT_EQ_INT(5, state.sum);
    CAUTEST_EXPECT_PTR_EQ(&second, cm_hash_str_remove(h, "key.2"));
    CAUTEST_EXPECT_NULL(cm_hash_str_remove(h, "key.2"));
    state.count = 0;
    state.sum = 0;
    cm_hash_str_clear(h, visit, &state);
    CAUTEST_EXPECT_EQ_INT(1, state.count);
    CAUTEST_EXPECT_EQ_INT(3, state.sum);
    CAUTEST_EXPECT_NULL(cm_hash_str_get(h, "key.1"));
    cm_hash_str_free(h, NULL, NULL);
    CAUTEST_EXPECT_EQ_U32(0, a.live);
    CAUTEST_EXPECT_EQ_U32(0, a.invalid_frees);
    test_allocator_cleanup(&a);
}

CAUTEST_CASE(key_length_boundaries)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    struct test_allocator a;
    test_allocator_init(&a);
    int value = 42;
    cm_hash_str_t* h = cm_hash_str_new(4, 8, &a.api);
    CAUTEST_ASSERT_NOT_NULL(h);
    CAUTEST_EXPECT_EQ_INT(0, cm_hash_str_set(h, &value, NULL, "1234567"));
    CAUTEST_EXPECT_EQ_INT(-1, cm_hash_str_set(h, &value, NULL, "12345678"));
    CAUTEST_EXPECT_NULL(cm_hash_str_get(h, "12345678"));
    CAUTEST_EXPECT_NULL(cm_hash_str_remove(h, "12345678"));
    CAUTEST_EXPECT_PTR_EQ(&value, cm_hash_str_get(h, "1234567"));
    cm_hash_str_free(h, NULL, NULL);
    CAUTEST_EXPECT_EQ_U32(0, a.live);
    test_allocator_cleanup(&a);
}

CAUTEST_CASE(constructor_allocation_failures_return_null)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    for (int fail = 1; fail <= 3; ++fail) {
        struct test_allocator a;
        test_allocator_init(&a);
        a.fail_at = fail;
        cm_hash_str_t* h = cm_hash_str_new(4, 32, &a.api);
        /* Do not dereference h: a broken constructor may return a freed pointer. */
        CAUTEST_EXPECT_NULL(h);
        CAUTEST_EXPECT_EQ_U32(0, a.live);
        CAUTEST_EXPECT_EQ_U32(0, a.invalid_frees);
        test_allocator_cleanup(&a);
    }
}

CAUTEST_CASE(insertion_allocation_failures_are_atomic)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    for (int which = 1; which <= 2; ++which) {
        struct test_allocator a;
        test_allocator_init(&a);
        int value = 42;
        cm_hash_str_t* h = cm_hash_str_new(4, 64, &a.api);
        CAUTEST_ASSERT_NOT_NULL(h);
        unsigned live = a.live;
        a.fail_at = (int)a.attempts + which;
        CAUTEST_EXPECT_EQ_INT(-1, cm_hash_str_set(h, &value, NULL, "insert"));
        CAUTEST_EXPECT_NULL(cm_hash_str_get(h, "insert"));
        CAUTEST_EXPECT_EQ_U32(live, a.live);
        a.fail_at = -1;
        CAUTEST_EXPECT_EQ_INT(0, cm_hash_str_set(h, &value, NULL, "insert"));
        cm_hash_str_free(h, NULL, NULL);
        CAUTEST_EXPECT_EQ_U32(0, a.live);
        test_allocator_cleanup(&a);
    }
}


CAUTEST_CASE(invalid_constructor_dimensions_do_not_allocate)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    struct test_allocator a; test_allocator_init(&a);
    CAUTEST_EXPECT_NULL(cm_hash_str_new(0,64,&a.api));
    CAUTEST_EXPECT_NULL(cm_hash_str_new(8,0,&a.api));
    CAUTEST_EXPECT_NULL(cm_hash_str_new(UINT32_MAX,64,&a.api));
    CAUTEST_EXPECT_EQ_U32(0,a.live); CAUTEST_EXPECT_EQ_U32(0,a.attempts);
    test_allocator_cleanup(&a);
}

CAUTEST_SUITE(cm_hash_str,
    CAUTEST_CASE_ENTRY(collision_replace_remove_and_clear),
    CAUTEST_CASE_ENTRY(key_length_boundaries),
    CAUTEST_CASE_ENTRY(constructor_allocation_failures_return_null),
    CAUTEST_CASE_ENTRY(insertion_allocation_failures_are_atomic),
    CAUTEST_CASE_ENTRY(invalid_constructor_dimensions_do_not_allocate));
