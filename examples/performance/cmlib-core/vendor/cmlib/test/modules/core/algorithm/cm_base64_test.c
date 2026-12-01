#include "test_common.h"
#include "cm_base64.h"

CAUTEST_CASE(known_vectors)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    static const char* const plain[] = {"", "f", "fo", "foo", "foob", "fooba", "foobar"};
    static const char* const encoded[] = {"", "Zg==", "Zm8=", "Zm9v", "Zm9vYg==", "Zm9vYmE=", "Zm9vYmFy"};
    for (size_t i = 0; i < CM_ARRAY_COUNT(plain); ++i) {
        char out[32];
        uint8_t decoded[32];
        memset(out, 0x5a, sizeof(out));
        memset(decoded, 0xa5, sizeof(decoded));
        CAUTEST_EXPECT_PTR_EQ(out, cm_base64_encode((const uint8_t*)plain[i], (int)strlen(plain[i]), out));
        CAUTEST_EXPECT_STREQ(encoded[i], out);
        CAUTEST_EXPECT_EQ_INT((int)strlen(plain[i]), cm_base64_decode(encoded[i], decoded));
        CAUTEST_EXPECT_MEMEQ(plain[i], decoded, strlen(plain[i]));
        CAUTEST_EXPECT_EQ_INT(0xa5, decoded[strlen(plain[i])]);
        CAUTEST_EXPECT_EQ_INT(0x5a, out[strlen(encoded[i]) + 1]);
    }
}

CAUTEST_CASE(length_helpers)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    for (int n = 0; n <= 256; ++n) {
        CAUTEST_EXPECT_EQ_INT(4 * ((n + 2) / 3) + 1, cm_base64_encode_len(n));
        CAUTEST_EXPECT_EQ_INT(n % 4 ? -1 : n / 4 * 3, cm_base64_decode_len(n));
    }
}

CAUTEST_CASE(all_byte_values_roundtrip)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t input[256], output[257];
    char encoded[345];
    for (unsigned i = 0; i < 256; ++i) input[i] = (uint8_t)i;
    for (int n = 0; n <= 256; ++n) {
        memset(output, 0x5a, sizeof(output));
        cm_base64_encode(input, n, encoded);
        CAUTEST_ASSERT_EQ_INT(n, cm_base64_decode(encoded, output));
        CAUTEST_EXPECT_MEMEQ(input, output, (size_t)n);
        CAUTEST_EXPECT_EQ_INT(0x5a, output[n]);
    }
}

CAUTEST_SUITE(cm_base64,
    CAUTEST_CASE_ENTRY(known_vectors),
    CAUTEST_CASE_ENTRY(length_helpers),
    CAUTEST_CASE_ENTRY(all_byte_values_roundtrip));
