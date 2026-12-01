#include "test_common.h"




CAUTEST_CASE(default_assert_returns)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    /* The supplied cm_assert is deliberately a no-op, not an abort handler. */
    cm_assert("probe", "unit", 123);
    CM_ASSERT(1);
    CM_ASSERT(0);
    CAUTEST_EXPECT_TRUE(1);
}

CAUTEST_SUITE(cm_base,
    CAUTEST_CASE_ENTRY(default_assert_returns));
