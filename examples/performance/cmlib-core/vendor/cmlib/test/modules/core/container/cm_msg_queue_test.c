#include "test_common.h"
#include "cm_msg_queue.h"

CAUTEST_CASE(invalid_init_and_empty)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[16], out[8];
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_init(NULL, mem, sizeof(mem), 0));
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_init(&q, NULL, sizeof(mem), 0));
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_init(&q, mem, 0, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_init(&q, mem, sizeof(mem), 2));
    CAUTEST_EXPECT_TRUE(cm_msg_queue_empty(&q));
    CAUTEST_EXPECT_EQ_U32(12, cm_msg_queue_space(&q));
    CAUTEST_EXPECT_EQ_INT(0,
                          cm_msg_queue_pop(&q, NULL, out, sizeof(out), NULL));
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_pos_data_size(&q, 0));
}

CAUTEST_CASE(attributes_data_and_wrap)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[18], out[8];
    uint16_t       a = 0x1234, b = 0xabcd, attr = 0;
    cm_msg_queue_init(&q, mem, sizeof(mem), sizeof(a));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_push(&q, &a, "hello", 5));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_push(&q, &b, "world", 5));
    CAUTEST_EXPECT_EQ_U32(2, cm_msg_queue_count(&q));
    CAUTEST_EXPECT_EQ_INT(5, cm_msg_queue_pos_data_size(&q, 1));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pos_data_cmp(&q, 1, "world", 5));
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_pos_data_cmp(&q, 1, "worlD", 5));
    CAUTEST_EXPECT_EQ_INT(5,
                          cm_msg_queue_pop(&q, &attr, out, sizeof(out), NULL));
    CAUTEST_EXPECT_EQ_INT(a, attr);
    CAUTEST_EXPECT_MEMEQ("hello", out, 5);
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_push(&q, &a, "again", 5));
    CAUTEST_EXPECT_EQ_INT(5,
                          cm_msg_queue_pop(&q, &attr, out, sizeof(out), NULL));
    CAUTEST_EXPECT_EQ_INT(b, attr);
    CAUTEST_EXPECT_MEMEQ("world", out, 5);
    CAUTEST_EXPECT_EQ_INT(5,
                          cm_msg_queue_pop(&q, &attr, out, sizeof(out), NULL));
    CAUTEST_EXPECT_MEMEQ("again", out, 5);
    CAUTEST_EXPECT_TRUE(cm_msg_queue_empty(&q));
}

CAUTEST_CASE(overflow_force_and_truncated_pop)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[12], out[8];
    cm_msg_queue_init(&q, mem, sizeof(mem), 0);
    cm_msg_queue_push(&q, NULL, "aaaa", 4);
    cm_msg_queue_push(&q, NULL, "bbbb", 4);
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_push(&q, NULL, "c", 1));
    CAUTEST_EXPECT_EQ_U32(2, cm_msg_queue_count(&q));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_push_force(&q, NULL, "cccc", 4));
    CAUTEST_EXPECT_EQ_INT(2, cm_msg_queue_pop(&q, NULL, out, 2, NULL));
    CAUTEST_EXPECT_MEMEQ("bb", out, 2);
    CAUTEST_EXPECT_EQ_INT(4, cm_msg_queue_pop(&q, NULL, out, 8, NULL));
    CAUTEST_EXPECT_MEMEQ("cccc", out, 4);
    cm_msg_queue_push(&q, NULL, "z", 1);
    cm_msg_queue_clr(&q);
    CAUTEST_EXPECT_TRUE(cm_msg_queue_empty(&q));
    CAUTEST_EXPECT_EQ_U32(10, cm_msg_queue_space(&q));
}

CAUTEST_CASE(peek_returns_copied_length)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[32], out[3] = {0, 0, 0x5a};
    uint16_t       attr = 0x1234;
    cm_msg_queue_init(&q, mem, sizeof(mem), 2);
    cm_msg_queue_push(&q, &attr, "hello", 5);
    /* Both public APIs document the number of bytes in the supplied buffer. */
    CAUTEST_EXPECT_EQ_INT(2, cm_msg_queue_pos_data(&q, 0, out, 2));
    CAUTEST_EXPECT_MEMEQ("he", out, 2);
    CAUTEST_EXPECT_EQ_INT(0x5a, out[2]);
    CAUTEST_EXPECT_EQ_INT(2, cm_msg_queue_pos_attr(&q, 0, out, 2));
    CAUTEST_EXPECT_MEMEQ(&attr, out, 2);
    CAUTEST_EXPECT_EQ_U32(1, cm_msg_queue_count(&q));
}

CAUTEST_CASE(zero_payload_pop_updates_count)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[16], out;
    uint16_t       attr = 1, received = 0;
    cm_msg_queue_init(&q, mem, sizeof(mem), 2);
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_push(&q, &attr, "", 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pop(&q, &received, &out, 1, NULL));
    CAUTEST_EXPECT_EQ_INT(attr, received);
    CAUTEST_EXPECT_TRUE(cm_msg_queue_empty(&q));
    CAUTEST_EXPECT_EQ_U32(0, cm_msg_queue_count(&q));
}

CAUTEST_CASE(empty_messages_and_attribute_peek_boundaries)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[32], out[8];
    uint16_t       attr = 0x1234;
    cm_msg_queue_init(&q, mem, sizeof(mem), 0);
    CAUTEST_ASSERT_EQ_INT(0, cm_msg_queue_push(&q, NULL, NULL, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pos_data(&q, 0, out, sizeof(out)));
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pop(&q, NULL, NULL, 0, NULL));
    CAUTEST_EXPECT_EQ_U32(0, q.count);
    CAUTEST_EXPECT_EQ_U32(0, q.ring.size);
    cm_msg_queue_init(&q, mem, sizeof(mem), 2);
    cm_msg_queue_push(&q, &attr, "hello", 5);
    memset(out, 0xa5, sizeof(out));
    CAUTEST_EXPECT_EQ_INT(2, cm_msg_queue_pos_attr(&q, 0, out, sizeof(out)));
    CAUTEST_EXPECT_MEMEQ(&attr, out, 2);
    for (unsigned i = 2; i < sizeof(out); ++i) {
        CAUTEST_EXPECT_EQ_INT(0xa5, out[i]);
    }
}

CAUTEST_CASE(oversized_force_push_is_nondestructive)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[32], out[8];
    uint16_t       attr = 1;
    cm_msg_queue_init(&q, mem, sizeof(mem), 2);
    cm_msg_queue_push(&q, &attr, "keep", 4);
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_push(&q, &attr, "x", UINT16_MAX));
    CAUTEST_EXPECT_EQ_INT(-1,
                          cm_msg_queue_push_force(&q, &attr, "x", UINT16_MAX));
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_push_force(&q, &attr, NULL, 2));
    CAUTEST_EXPECT_EQ_U32(1, q.count);
    CAUTEST_EXPECT_EQ_INT(4,
                          cm_msg_queue_pop(&q, NULL, out, sizeof(out), NULL));
    CAUTEST_EXPECT_MEMEQ("keep", out, 4);
}

CAUTEST_CASE(queue_offsets_work_past_64k)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t*       mem  = malloc(140000);
    uint8_t*       data = malloc(40000);
    uint8_t        out;
    CAUTEST_ASSERT_NOT_NULL(mem);
    CAUTEST_ASSERT_NOT_NULL(data);
    memset(data, 0x5a, 40000);
    cm_msg_queue_init(&q, mem, 140000, 0);
    for (unsigned i = 0; i < 3; ++i) {
        CAUTEST_ASSERT_EQ_INT(0, cm_msg_queue_push(&q, NULL, data, 40000));
    }
    CAUTEST_EXPECT_EQ_INT(40000, cm_msg_queue_pos_data_size(&q, 2));
    CAUTEST_EXPECT_EQ_INT(1, cm_msg_queue_pos_data(&q, 2, &out, 1));
    CAUTEST_EXPECT_EQ_INT(0x5a, out);
    for (unsigned i = 0; i < 3; ++i) {
        CAUTEST_ASSERT_EQ_INT(1, cm_msg_queue_pop(&q, NULL, &out, 1, NULL));
    }
    CAUTEST_EXPECT_EQ_U32(0, q.count);
    free(data);
    free(mem);
}

CAUTEST_CASE(original_length_truncation_discard_and_invalid_buffer)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_msg_queue_t q;
    uint8_t        mem[32], out[3] = {0, 0, 0xa5};
    uint16_t       attr = 0x1234, got = 0, length = 999;
    cm_msg_queue_init(&q, mem, sizeof(mem), 2);
    cm_msg_queue_push(&q, &attr, "hello", 5);
    cm_msg_queue_push(&q, &attr, "next", 4);
    CAUTEST_EXPECT_EQ_INT(2, cm_msg_queue_pop(&q, &got, out, 2, &length));
    CAUTEST_EXPECT_EQ_UINT(5, length);
    CAUTEST_EXPECT_EQ_UINT(attr, got);
    CAUTEST_EXPECT_MEMEQ("he", out, 2);
    CAUTEST_EXPECT_EQ_UINT(0xa5, out[2]);
    CAUTEST_EXPECT_EQ_UINT(1, q.count);
    CAUTEST_EXPECT_EQ_INT(-1, cm_msg_queue_pop(&q, NULL, NULL, 1, &length));
    CAUTEST_EXPECT_EQ_UINT(0, length);
    CAUTEST_EXPECT_EQ_UINT(1, q.count);
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pop(&q, NULL, NULL, 0, &length));
    CAUTEST_EXPECT_EQ_UINT(4, length);
    CAUTEST_EXPECT_EQ_UINT(0, q.count);
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pop(&q, NULL, out, 2, &length));
    CAUTEST_EXPECT_EQ_UINT(0, length);
    cm_msg_queue_push(&q, &attr, NULL, 0);
    CAUTEST_EXPECT_EQ_INT(0, cm_msg_queue_pop(&q, &got, NULL, 0, &length));
    CAUTEST_EXPECT_EQ_UINT(0, length);
    CAUTEST_EXPECT_EQ_UINT(0, q.count);
}

CAUTEST_SUITE(
    cm_msg_queue,
    CAUTEST_CASE_ENTRY(original_length_truncation_discard_and_invalid_buffer),
    CAUTEST_CASE_ENTRY(invalid_init_and_empty),
    CAUTEST_CASE_ENTRY(attributes_data_and_wrap),
    CAUTEST_CASE_ENTRY(overflow_force_and_truncated_pop),
    CAUTEST_CASE_ENTRY(peek_returns_copied_length),
    CAUTEST_CASE_ENTRY(zero_payload_pop_updates_count),
    CAUTEST_CASE_ENTRY(empty_messages_and_attribute_peek_boundaries),
    CAUTEST_CASE_ENTRY(oversized_force_push_is_nondestructive),
    CAUTEST_CASE_ENTRY(queue_offsets_work_past_64k));
