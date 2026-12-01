#include "test_common.h"
#include "cm_crc.h"

/* Independent bit-at-a-time oracles: never use the product lookup tables. */
static uint32_t crc32_reference(const uint8_t* data, size_t len)
{
    uint32_t crc = UINT32_MAX;
    for (size_t i = 0; i < len; ++i) {
        crc ^= data[i];
        for (unsigned b = 0; b < 8; ++b)
            crc = (crc >> 1) ^ ((crc & 1) ? UINT32_C(0xedb88320) : 0);
    }
    return ~crc;
}
static uint16_t crc16_reference(const uint8_t* data, size_t len, int reflected)
{
    uint16_t crc = reflected ? 0xffff : 0;
    for (size_t i = 0; i < len; ++i) {
        crc ^= reflected ? data[i] : (uint16_t)((uint16_t)data[i] << 8);
        for (unsigned b = 0; b < 8; ++b) {
            if (reflected) crc = (crc >> 1) ^ ((crc & 1) ? 0xa001 : 0);
            else crc = (uint16_t)((crc << 1) ^ ((crc & 0x8000) ? 0x1021 : 0));
        }
    }
    return crc;
}

CAUTEST_CASE(check_values)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    const char* data = "123456789";
    CAUTEST_EXPECT_EQ_U32(0x4b37, cm_crc_modbus(data, 9));
    CAUTEST_EXPECT_EQ_U32(0x31c3, cm_crc_xmodem(data, 9));
    CAUTEST_EXPECT_EQ_U32(UINT32_C(0xcbf43926), cm_crc_crc32(data, 9));
}

CAUTEST_CASE(empty_input)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_U32(0xffff, cm_crc_modbus("", 0));
    CAUTEST_EXPECT_EQ_U32(0, cm_crc_xmodem("", 0));
    CAUTEST_EXPECT_EQ_U32(0, cm_crc_crc32("", 0));
}

CAUTEST_CASE(chunked_update_and_repeat_final)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t data[127];
    cm_crc_dev_t dev;
    for (unsigned i = 0; i < sizeof(data); ++i) data[i] = (uint8_t)(i * 17);
    for (unsigned split = 0; split <= sizeof(data); ++split) {
        CM_CRC_CRC32_INIT(dev);
        cm_crc_update(&dev, data, split);
        cm_crc_update(&dev, data + split, sizeof(data) - split);
        CAUTEST_EXPECT_EQ_U32(crc32_reference(data, sizeof(data)), cm_crc_final(&dev));
        CAUTEST_EXPECT_EQ_U32(crc32_reference(data, sizeof(data)), cm_crc_final(&dev));
    }
}

CAUTEST_CASE(crc8_and_crc32_non_reflected)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_crc_dev_t dev;
    cm_crc_init(&dev, 8, 7, 0, 0, 0, 0, cm_crctable8_07);
    cm_crc_update(&dev, "123456789", 9);
    CAUTEST_EXPECT_EQ_U32(0xf4, cm_crc_final(&dev));
    cm_crc_init(&dev, 32, 0x04c11db7, UINT32_MAX, 0, 0, 0, cm_crctable32_04c11db7);
    cm_crc_update(&dev, "123456789", 9);
    CAUTEST_EXPECT_EQ_U32(UINT32_C(0x0376e6e7), cm_crc_final(&dev));
}

CAUTEST_CASE(all_lengths_against_bitwise_oracle)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint32_t seed = 0x435243;
    uint8_t data[256];
    for (unsigned i = 0; i < sizeof(data); ++i) data[i] = (uint8_t)(test_random(&seed) >> 24);
    for (unsigned n = 0; n <= sizeof(data); ++n) {
        CAUTEST_EXPECT_EQ_U32(crc32_reference(data, n), cm_crc_crc32(data, n));
        CAUTEST_EXPECT_EQ_U32(crc16_reference(data, n, 1), cm_crc_modbus(data, n));
        CAUTEST_EXPECT_EQ_U32(crc16_reference(data, n, 0), cm_crc_xmodem(data, n));
    }
}

CAUTEST_SUITE(cm_crc,
    CAUTEST_CASE_ENTRY(check_values),
    CAUTEST_CASE_ENTRY(empty_input),
    CAUTEST_CASE_ENTRY(chunked_update_and_repeat_final),
    CAUTEST_CASE_ENTRY(crc8_and_crc32_non_reflected),
    CAUTEST_CASE_ENTRY(all_lengths_against_bitwise_oracle));
