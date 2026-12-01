#include "test_common.h"
#include "cm_compiler.h"

struct CM_PACK packed_probe { uint8_t byte; uint32_t word; };
static uint8_t aligned_probe[32] CM_ALIGN(32);
static const int section_probe CM_SECTION(".cmtest.compiler") CM_USED = 42;
CM_WEAK int weak_probe(void) { return 7; }
cm_static_inline int add_one(int x) { return x + 1; }

CAUTEST_CASE(gnu_layout_and_attributes)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_U64(5, sizeof(struct packed_probe));
    CAUTEST_EXPECT_EQ_U64(1, offsetof(struct packed_probe, word));
    CAUTEST_EXPECT_EQ_U64(0, (uintptr_t)aligned_probe % 32);
    CAUTEST_EXPECT_EQ_INT(42, section_probe);
    CAUTEST_EXPECT_EQ_INT(7, weak_probe());
    CAUTEST_EXPECT_EQ_INT(10, add_one(9));
}

CAUTEST_SUITE(cm_compiler,
    CAUTEST_CASE_ENTRY(gnu_layout_and_attributes));
