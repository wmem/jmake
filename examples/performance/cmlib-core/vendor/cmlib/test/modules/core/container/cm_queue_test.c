#include "test_common.h"
#include "cm_queue.h"

CAUTEST_CASE(empty_full_and_reject_overflow)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint32_t storage[3], value = 99;
    cm_queue_t q;
    CAUTEST_EXPECT_EQ_INT(0, cm_queue_init(&q, storage, sizeof(storage[0]), 3));
    CAUTEST_EXPECT_TRUE(cm_queue_empty(&q));
    CAUTEST_EXPECT_FALSE(cm_queue_full(&q));
    CAUTEST_EXPECT_EQ_INT(-1, cm_queue_pop(&q, &value));
    CAUTEST_EXPECT_EQ_U32(99, value);
    for (uint32_t n = 1; n <= 3; ++n) CAUTEST_EXPECT_EQ_INT(0, cm_queue_push(&q, &n));
    CAUTEST_EXPECT_TRUE(cm_queue_full(&q));
    CAUTEST_EXPECT_EQ_INT(-1, cm_queue_push(&q, &value));
    CAUTEST_EXPECT_EQ_INT(-1, cm_queue_push_head(&q, &value));
    for (uint32_t n = 1; n <= 3; ++n) {
        CAUTEST_EXPECT_EQ_INT(0, cm_queue_pop(&q, &value));
        CAUTEST_EXPECT_EQ_U32(n, value);
    }
    CAUTEST_EXPECT_TRUE(cm_queue_empty(&q));
}

CAUTEST_CASE(head_force_peek_and_clear)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint16_t storage[3], a = 1, b = 2, c = 3, d = 4, out;
    cm_queue_t q;
    cm_queue_init(&q, storage, sizeof(a), 3);
    cm_queue_push(&q, &b);
    cm_queue_push_head(&q, &a);
    cm_queue_push(&q, &c);
    CAUTEST_EXPECT_EQ_INT(0, cm_queue_get(&q, 1, &out));
    CAUTEST_EXPECT_EQ_INT(2, out);
    CAUTEST_ASSERT_NOT_NULL(cm_queue_pos(&q, 0));
    CAUTEST_EXPECT_EQ_INT(1, *(uint16_t*)cm_queue_pos(&q, 0));
    CAUTEST_EXPECT_NULL(cm_queue_pos(&q, 3));
    CAUTEST_EXPECT_EQ_INT(-1, cm_queue_get(&q, 3, &out));
    CAUTEST_EXPECT_TRUE(cm_queue_exist(&q, &a));
    CAUTEST_EXPECT_FALSE(cm_queue_exist(&q, &d));
    CAUTEST_EXPECT_EQ_INT(0, cm_queue_push_force(&q, &d));
    CAUTEST_EXPECT_FALSE(cm_queue_exist(&q, &a));
    CAUTEST_EXPECT_EQ_INT(3, cm_queue_count(&q));
    cm_queue_pop(&q, NULL);
    cm_queue_pop(&q, &out);
    CAUTEST_EXPECT_EQ_INT(3, out);
    cm_queue_pop(&q, &out);
    CAUTEST_EXPECT_EQ_INT(4, out);
    cm_queue_push(&q, &a);
    CAUTEST_EXPECT_EQ_INT(0, cm_queue_clr(&q));
    CAUTEST_EXPECT_TRUE(cm_queue_empty(&q));
}

CAUTEST_CASE(deterministic_deque_model)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint32_t seed = 0x51554555, storage[7], model[7] = {0};
    cm_queue_t q;
    unsigned count = 0;
    cm_queue_init(&q, storage, sizeof(storage[0]), 7);
    for (unsigned step = 0; step < 3000; ++step) {
        unsigned op = test_random(&seed) >> 29;
        uint32_t value = test_random(&seed), out;
        if (op <= 2) {
            int rc = op == 0 ? cm_queue_push_head(&q, &value) :
                     op == 1 ? cm_queue_push(&q, &value) : cm_queue_push_force(&q, &value);
            CAUTEST_ASSERT_EQ_INT(count == 7 && op != 2 ? -1 : 0, rc);
            if (count == 7 && op == 2) {
                memmove(model, model + 1, 6 * sizeof(*model));
                --count;
            }
            if (count < 7) {
                if (op == 0) {
                    memmove(model + 1, model, count * sizeof(*model));
                    model[0] = value;
                }
                else model[count] = value;
                ++count;
            }
        } else if (op <= 5) {
            int rc = cm_queue_pop(&q, &out);
            CAUTEST_ASSERT_EQ_INT(count ? 0 : -1, rc);
            if (count) {
                CAUTEST_ASSERT_EQ_U32(model[0], out);
                --count;
                memmove(model, model + 1, count * sizeof(*model));
            }
        } else if (op == 6) { cm_queue_clr(&q);
            count = 0;
        }
        CAUTEST_ASSERT_EQ_INT(count, cm_queue_count(&q));
        for (unsigned i = 0; i < count; ++i) {
            CAUTEST_ASSERT_EQ_INT(0, cm_queue_get(&q, (uint16_t)i, &out));
            CAUTEST_ASSERT_EQ_U32(model[i], out);
        }
    }
}

CAUTEST_SUITE(cm_queue,
    CAUTEST_CASE_ENTRY(empty_full_and_reject_overflow),
    CAUTEST_CASE_ENTRY(head_force_peek_and_clear),
    CAUTEST_CASE_ENTRY(deterministic_deque_model));
