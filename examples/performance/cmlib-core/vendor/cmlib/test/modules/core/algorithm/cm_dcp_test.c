#include "test_common.h"
#include "cm_dcp.h"

CAUTEST_CASE(valid_bit_counts)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp_bits_valid(0));
    for (unsigned n = 0; n < 32; ++n) {
        CAUTEST_EXPECT_EQ_INT(n + 1, cm_dcp_bits_valid(UINT32_C(1) << n));
    }
    CAUTEST_EXPECT_EQ_INT(32, cm_dcp_bits_valid(UINT32_MAX));
}

CAUTEST_CASE(zigzag_boundaries)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    const int32_t values[] = {0, -1, 1, -2, 2, INT16_MIN, INT16_MAX, INT32_MIN, INT32_MAX};
    const uint32_t expected[] = {0, 1, 2, 3, 4, 65535, 65534, UINT32_MAX, UINT32_MAX - 1};
    for (size_t i = 0; i < CM_ARRAY_COUNT(values); ++i) {
        CAUTEST_EXPECT_EQ_U32(expected[i], cm_dcp32_int2zig(values[i]));
        CAUTEST_EXPECT_EQ_INT(values[i], cm_dcp32_zig2int(expected[i]));
        if (values[i] >= INT16_MIN && values[i] <= INT16_MAX) {
            CAUTEST_EXPECT_EQ_U32(expected[i], cm_dcp16_int2zig((int16_t)values[i]));
            CAUTEST_EXPECT_EQ_INT(values[i], cm_dcp16_zig2int((uint16_t)expected[i]));
        }
    }
}

CAUTEST_CASE(delta_transform)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    int16_t a[] = {100, 101, 98, 105};
    int32_t b[] = {100, 101, 98, 105};
    const int16_t da[] = {100, 1, -3, 7}, original_a[] = {100, 101, 98, 105};
    const int32_t db[] = {100, 1, -3, 7}, original_b[] = {100, 101, 98, 105};
    cm_dcp16_small_sub(a, 4);
    cm_dcp32_small_sub(b, 4);
    CAUTEST_EXPECT_MEMEQ(da, a, sizeof(a));
    CAUTEST_EXPECT_MEMEQ(db, b, sizeof(b));
    cm_dcp16_small_add(a, 4);
    cm_dcp32_small_add(b, 4);
    CAUTEST_EXPECT_MEMEQ(original_a, a, sizeof(a));
    CAUTEST_EXPECT_MEMEQ(original_b, b, sizeof(b));
}

CAUTEST_CASE(varint_wire_encoding)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint16_t a[] = {0, 127, 128, 16383, 65535};
    uint32_t b[] = {0, 127, 128, 16383, UINT32_MAX};
    const uint8_t ea[] = {0, 127, 128, 1, 255, 127, 255, 255, 3};
    const uint8_t eb[] = {0, 127, 128, 1, 255, 127, 255, 255, 255, 255, 15};
    uint8_t out[32];
    CAUTEST_ASSERT_EQ_INT(sizeof(ea), cm_dcp16_8bit_encode(a, 5, out, sizeof(out)));
    CAUTEST_EXPECT_MEMEQ(ea, out, sizeof(ea));
    CAUTEST_ASSERT_EQ_INT(sizeof(eb), cm_dcp32_8bit_encode(b, 5, out, sizeof(out)));
    CAUTEST_EXPECT_MEMEQ(eb, out, sizeof(eb));
}

CAUTEST_CASE(encode_capacity)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint16_t a = 128;
    uint32_t b = 128;
    uint8_t out[3] = {0x5a, 0x5a, 0x5a};
    CAUTEST_EXPECT_EQ_INT(-1, cm_dcp16_8bit_encode(&a, 1, out, 1));
    CAUTEST_EXPECT_EQ_INT(0x5a, out[1]);
    CAUTEST_EXPECT_EQ_INT(-1, cm_dcp32_8bit_encode(&b, 1, out, 1));
    CAUTEST_EXPECT_EQ_INT(0x5a, out[1]);
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp32_8bit_encode(&b, 0, out, 0));
}

CAUTEST_CASE(decode_exact_capacity16_keeps_canary)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t encoded[] = {0x80, 0x01};
    /* The extra element is a canary, NOT part of the capacity passed to the API. */
    uint16_t out[2] = {0xaaaa, 0xbeef};
    CAUTEST_EXPECT_EQ_INT(1, cm_dcp16_8bit_decode(encoded, 2, out, 1));
    CAUTEST_EXPECT_EQ_INT(128, out[0]);
    CAUTEST_EXPECT_EQ_INT(0xbeef, out[1]);
}

CAUTEST_CASE(decode_exact_capacity32_keeps_canary)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t encoded[] = {0x80, 0x01};
    uint32_t out[2] = {0xaaaaaaaa, 0xdeadbeef};
    CAUTEST_EXPECT_EQ_INT(1, cm_dcp32_8bit_decode(encoded, 2, out, 1));
    CAUTEST_EXPECT_EQ_U32(128, out[0]);
    CAUTEST_EXPECT_EQ_U32(UINT32_C(0xdeadbeef), out[1]);
}

CAUTEST_CASE(zero_capacity_does_not_write)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t encoded[] = {1};
    uint16_t a = 0x55aa;
    uint32_t b = 0xaabbccdd;
    CAUTEST_EXPECT_EQ_INT(-1, cm_dcp16_8bit_decode(encoded, 1, &a, 0));
    CAUTEST_EXPECT_EQ_U32(0x55aa, a);
    CAUTEST_EXPECT_EQ_INT(-1, cm_dcp32_8bit_decode(encoded, 1, &b, 0));
    CAUTEST_EXPECT_EQ_U32(UINT32_C(0xaabbccdd), b);
}

CAUTEST_CASE(compress_roundtrip)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    int16_t input16[] = {10, 12, 9, -5, 20};
    int32_t input32[] = {10000, 10005, 9999, -20000, 0};
    int16_t saved16[5], out16[6];
    int32_t saved32[5], out32[6];
    uint8_t encoded[64];
    memcpy(saved16, input16, sizeof(input16));
    memcpy(saved32, input32, sizeof(input32));
    int len = cm_dcp16_compress(input16, 5, encoded, sizeof(encoded));
    CAUTEST_ASSERT_TRUE(len > 0);
    CAUTEST_ASSERT_EQ_INT(5, cm_dcp16_decompress(encoded, (uint32_t)len, out16, 6));
    CAUTEST_EXPECT_MEMEQ(saved16, out16, sizeof(saved16));
    len = cm_dcp32_compress(input32, 5, encoded, sizeof(encoded));
    CAUTEST_ASSERT_TRUE(len > 0);
    CAUTEST_ASSERT_EQ_INT(5, cm_dcp32_decompress(encoded, (uint32_t)len, out32, 6));
    CAUTEST_EXPECT_MEMEQ(saved32, out32, sizeof(saved32));
}


CAUTEST_CASE(empty_input_and_zero_count_are_noops)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    uint16_t a = 0xbeef; uint32_t b = 0xdeadbeef;
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp16_8bit_decode(NULL, 0, &a, 1));
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp32_8bit_decode(NULL, 0, &b, 1));
    CAUTEST_EXPECT_EQ_U32(0xbeef, a); CAUTEST_EXPECT_EQ_U32(0xdeadbeef, b);
    cm_dcp16_small_sub(NULL, 0); cm_dcp16_small_add(NULL, 0);
    cm_dcp32_small_sub(NULL, 0); cm_dcp32_small_add(NULL, 0);
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp16_compress(NULL, 0, NULL, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp32_compress(NULL, 0, NULL, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp16_decompress(NULL, 0, NULL, 0));
    CAUTEST_EXPECT_EQ_INT(0, cm_dcp32_decompress(NULL, 0, NULL, 0));
}

CAUTEST_CASE(malformed_varints_fail_without_writing_partial_values)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    uint8_t bad16[][6] = {{0x80}, {0xff,0xff,4}, {0x80,0x80,0x80}, {0x80,0x80,0x80,0}};
    uint8_t bad32[][6] = {{0x80}, {0xff,0xff,0xff,0xff,0x10}, {0x80,0x80,0x80,0x80,0x80}, {0x80,0x80,0x80,0x80,0x80,0}};
    const unsigned n16[] = {1,3,3,4}, n32[] = {1,5,5,6};
    for (unsigned i=0;i<4;++i) {
        uint16_t a[2]={0xbeef,0x1234}; uint32_t b[2]={0xdeadbeef,0x12345678};
        CAUTEST_EXPECT_EQ_INT(-1, cm_dcp16_8bit_decode(bad16[i],n16[i],a,1));
        CAUTEST_EXPECT_EQ_INT(-1, cm_dcp32_8bit_decode(bad32[i],n32[i],b,1));
        CAUTEST_EXPECT_EQ_U32(0xbeef,a[0]); CAUTEST_EXPECT_EQ_U32(0x1234,a[1]);
        CAUTEST_EXPECT_EQ_U32(0xdeadbeef,b[0]); CAUTEST_EXPECT_EQ_U32(0x12345678,b[1]);
    }
    uint8_t two[]={1,2}; uint32_t out[2]={99,0x55aa};
    CAUTEST_EXPECT_EQ_INT(-1,cm_dcp32_8bit_decode(two,2,out,1));
    CAUTEST_EXPECT_EQ_U32(1,out[0]); CAUTEST_EXPECT_EQ_U32(0x55aa,out[1]);
}

CAUTEST_CASE(full_width_varints_and_extreme_delta_roundtrip)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    uint8_t max16[]={255,255,3}, max32[]={255,255,255,255,15};
    uint16_t u16; uint32_t u32;
    CAUTEST_ASSERT_EQ_INT(1,cm_dcp16_8bit_decode(max16,3,&u16,1));
    CAUTEST_ASSERT_EQ_INT(1,cm_dcp32_8bit_decode(max32,5,&u32,1));
    CAUTEST_EXPECT_EQ_U32(UINT16_MAX,u16); CAUTEST_EXPECT_EQ_U32(UINT32_MAX,u32);
    int16_t a[]={INT16_MIN,INT16_MAX,0,-1,INT16_MIN,INT16_MAX}, a0[6], ao[6];
    int32_t b[]={INT32_MIN,INT32_MAX,0,-1,INT32_MIN,INT32_MAX}, b0[6], bo[6];
    memcpy(a0,a,sizeof(a)); memcpy(b0,b,sizeof(b)); uint8_t bytes[64];
    int n=cm_dcp16_compress(a,6,bytes,sizeof(bytes)); CAUTEST_ASSERT_TRUE(n>0);
    CAUTEST_ASSERT_EQ_INT(6,cm_dcp16_decompress(bytes,(uint32_t)n,ao,6));
    CAUTEST_EXPECT_MEMEQ(a0,ao,sizeof(a0));
    n=cm_dcp32_compress(b,6,bytes,sizeof(bytes)); CAUTEST_ASSERT_TRUE(n>0);
    CAUTEST_ASSERT_EQ_INT(6,cm_dcp32_decompress(bytes,(uint32_t)n,bo,6));
    CAUTEST_EXPECT_MEMEQ(b0,bo,sizeof(b0));
}

CAUTEST_CASE(all_int16_zigzags_and_random_int32_deltas)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    for (int32_t n=INT16_MIN;n<=INT16_MAX;++n) {
        uint16_t expected=(uint16_t)(n<0 ? -2*n-1 : 2*n);
        CAUTEST_ASSERT_EQ_U32(expected,cm_dcp16_int2zig((int16_t)n));
        CAUTEST_ASSERT_EQ_INT(n,cm_dcp16_zig2int(expected));
    }
    uint32_t seed=0x456789ab;
    for (unsigned turn=0;turn<100;++turn) {
        int32_t data[64], saved[64], out[64]; uint8_t wire[320];
        for (unsigned i=0;i<64;++i) {
            uint32_t u=test_random(&seed);
            data[i]=u<=INT32_MAX ? (int32_t)u : -1-(int32_t)(UINT32_MAX-u);
        }
        memcpy(saved,data,sizeof(data));
        int len=cm_dcp32_compress(data,64,wire,sizeof(wire)); CAUTEST_ASSERT_TRUE(len>0);
        CAUTEST_ASSERT_EQ_INT(64,cm_dcp32_decompress(wire,(uint32_t)len,out,64));
        CAUTEST_ASSERT_MEMEQ(saved,out,sizeof(saved));
    }
}

CAUTEST_SUITE(cm_dcp,
    CAUTEST_CASE_ENTRY(valid_bit_counts),
    CAUTEST_CASE_ENTRY(zigzag_boundaries),
    CAUTEST_CASE_ENTRY(delta_transform),
    CAUTEST_CASE_ENTRY(varint_wire_encoding),
    CAUTEST_CASE_ENTRY(encode_capacity),
    CAUTEST_CASE_ENTRY(decode_exact_capacity16_keeps_canary),
    CAUTEST_CASE_ENTRY(decode_exact_capacity32_keeps_canary),
    CAUTEST_CASE_ENTRY(zero_capacity_does_not_write),
    CAUTEST_CASE_ENTRY(compress_roundtrip),
    CAUTEST_CASE_ENTRY(empty_input_and_zero_count_are_noops),
    CAUTEST_CASE_ENTRY(malformed_varints_fail_without_writing_partial_values),
    CAUTEST_CASE_ENTRY(full_width_varints_and_extreme_delta_roundtrip),
    CAUTEST_CASE_ENTRY(all_int16_zigzags_and_random_int32_deltas));
