#include "test_common.h"
#include "cm_export.h"

struct export_record { const char* name; uint32_t value; };
static const CM_EXPORT_VAR_BEGIN(struct export_record, unit_export);
static const CM_EXPORT_VAR_END(struct export_record, unit_export);
static const CM_EXPORT_VAR(struct export_record, first, unit_export, 1) = {"first", 11};
static const CM_EXPORT_VAR(struct export_record, second, unit_export, 2) = {"second", 22};
static CM_EXPORT_DATA_DEF(uint32_t, mutable_value, unit_mutable, data) = 31;

CAUTEST_CASE(sorted_linker_registration_and_stride)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    const struct export_record* each;
    unsigned count = 0;
    const char* names[] = {"first", "second"};
    CM_EXPORT_VAR_FOREACH(each, unit_export) {
        CAUTEST_ASSERT_TRUE(count < 2);
        CAUTEST_EXPECT_EQ_U64(0, (uintptr_t)each % 16);
        CAUTEST_EXPECT_STREQ(names[count], each->name);
        CAUTEST_EXPECT_EQ_U32(11 * (count + 1), each->value);
        ++count;
    }
    CAUTEST_EXPECT_EQ_UINT(2, count);
    CAUTEST_EXPECT_PTR_EQ(&second, CM_EP_NEXT(&first));
    mutable_value += 1;
    CAUTEST_EXPECT_EQ_U32(32, mutable_value);
}

CAUTEST_SUITE(cm_export,
    CAUTEST_CASE_ENTRY(sorted_linker_registration_and_stride));
