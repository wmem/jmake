#include "test_common.h"
#include "cm_ringbuf.h"

CAUTEST_CASE(capacity_and_partial_io)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t mem[5], out[8];
    cm_ringbuf_t rb;
    cm_ringbuf_init(&rb, mem, 5);
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_get(&rb, out, 8));
    CAUTEST_EXPECT_EQ_INT(5, cm_ringbuf_put(&rb, "abcdef", 6));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_space_size(&rb));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_putchar(&rb, 'x'));
    CAUTEST_EXPECT_EQ_INT(5, cm_ringbuf_get(&rb, out, 8));
    CAUTEST_EXPECT_MEMEQ("abcde", out, 5);
    CAUTEST_EXPECT_EQ_INT(5, cm_ringbuf_space_size(&rb));
}

CAUTEST_CASE(wraparound_peek_compare_remove)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t mem[5], out[8];
    cm_ringbuf_t rb;
    cm_ringbuf_init(&rb, mem, 5);
    cm_ringbuf_put(&rb, "abcd", 4);
    cm_ringbuf_get(&rb, out, 3);
    cm_ringbuf_put(&rb, "efgh", 4);
    CAUTEST_EXPECT_EQ_INT(4, cm_ringbuf_read(&rb, 1, out, 8));
    CAUTEST_EXPECT_MEMEQ("efgh", out, 4);
    CAUTEST_EXPECT_EQ_INT(5, cm_ringbuf_data_size(&rb));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_compare(&rb, 0, "defgh", 5));
    CAUTEST_EXPECT_EQ_INT(-1, cm_ringbuf_compare(&rb, 0, "deXgh", 5));
    CAUTEST_EXPECT_EQ_INT(-1, cm_ringbuf_compare(&rb, 1, "efghx", 5));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_read(&rb, 5, out, 1));
    CAUTEST_EXPECT_EQ_INT(3, cm_ringbuf_head_rm(&rb, 3));
    CAUTEST_EXPECT_EQ_INT(2, cm_ringbuf_get(&rb, out, 8));
    CAUTEST_EXPECT_MEMEQ("gh", out, 2);
}

CAUTEST_CASE(forced_byte_and_clear)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t mem[1], byte = 0;
    cm_ringbuf_t rb;
    cm_ringbuf_init(&rb, mem, 1);
    CAUTEST_EXPECT_EQ_INT(1, cm_ringbuf_putchar_force(&rb, 1));
    CAUTEST_EXPECT_EQ_INT(1, cm_ringbuf_putchar_force(&rb, 2));
    CAUTEST_EXPECT_EQ_INT(1, cm_ringbuf_getchar(&rb, &byte));
    CAUTEST_EXPECT_EQ_INT(2, byte);
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_getchar(&rb, &byte));
    cm_ringbuf_putchar(&rb, 3);
    cm_ringbuf_clr(&rb);
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_data_size(&rb));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_put(&rb, &byte, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_ringbuf_head_rm(&rb, 3));
}

CAUTEST_CASE(deterministic_byte_fifo_model)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t storage[17], model[17] = {0}, in[23], out[23];
    unsigned count = 0;
    uint32_t seed = 0x52494e47;
    cm_ringbuf_t rb;
    cm_ringbuf_init(&rb, storage, 17);
    for (unsigned step = 0; step < 3000; ++step) {
        unsigned op = test_random(&seed) >> 29, len = (test_random(&seed) >> 16) % 24;
        for (unsigned i = 0; i < len; ++i) in[i] = (uint8_t)(test_random(&seed) >> 24);
        if (op <= 2) {
            unsigned expected = len < 17 - count ? len : 17 - count;
            CAUTEST_ASSERT_EQ_INT(expected, cm_ringbuf_put(&rb, in, len));
            memcpy(model + count, in, expected);
            count += expected;
        } else if (op <= 4) {
            unsigned expected = len < count ? len : count;
            CAUTEST_ASSERT_EQ_INT(expected, cm_ringbuf_get(&rb, out, len));
            CAUTEST_ASSERT_MEMEQ(model, out, expected);
            count -= expected;
            memmove(model, model + expected, count);
        } else if (op == 5) {
            uint8_t value = (uint8_t)len;
            cm_ringbuf_putchar_force(&rb, value);
            if (count == 17) {
                --count;
                memmove(model, model + 1, count);
            }
            model[count++] = value;
        } else if (op == 6) {
            unsigned expected = len < count ? len : count;
            CAUTEST_ASSERT_EQ_INT(expected, cm_ringbuf_head_rm(&rb, len));
            count -= expected;
            memmove(model, model + expected, count);
        } else { cm_ringbuf_clr(&rb);
            count = 0;
        }
        CAUTEST_ASSERT_EQ_INT(count, cm_ringbuf_data_size(&rb));
        CAUTEST_ASSERT_EQ_INT(17 - count, cm_ringbuf_space_size(&rb));
        CAUTEST_ASSERT_EQ_INT(count, cm_ringbuf_read(&rb, 0, out, sizeof(out)));
        CAUTEST_ASSERT_MEMEQ(model, out, count);
    }
}

CAUTEST_SUITE(cm_ringbuf,
    CAUTEST_CASE_ENTRY(capacity_and_partial_io),
    CAUTEST_CASE_ENTRY(wraparound_peek_compare_remove),
    CAUTEST_CASE_ENTRY(forced_byte_and_clear),
    CAUTEST_CASE_ENTRY(deterministic_byte_fifo_model));
