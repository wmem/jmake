#include "test_common.h"
#include "cm_color.h"



CAUTEST_CASE(rgb_channels_and_combinations)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_U32(0, CM_COLOR_OFF);
    CAUTEST_EXPECT_EQ_U32(0xffffff, CM_COLOR_ON);
    CAUTEST_EXPECT_EQ_U32(0xff0000, CM_COLOR_RED);
    CAUTEST_EXPECT_EQ_U32(0x00ff00, CM_COLOR_GREEN);
    CAUTEST_EXPECT_EQ_U32(0x0000ff, CM_COLOR_BLUE);
    CAUTEST_EXPECT_EQ_U32(CM_COLOR_RED | CM_COLOR_GREEN, CM_COLOR_ORANGE);
    CAUTEST_EXPECT_EQ_U32(CM_COLOR_RED | CM_COLOR_GREEN | CM_COLOR_BLUE, CM_COLOR_ON);
}

CAUTEST_SUITE(cm_color,
    CAUTEST_CASE_ENTRY(rgb_channels_and_combinations));
