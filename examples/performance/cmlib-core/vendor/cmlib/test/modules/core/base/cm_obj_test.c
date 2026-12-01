#include "test_common.h"
#include "cm_obj.h"

CAUTEST_CASE(register_find_remove)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    static cm_obj_type_t type = {.name = "test.object.type"};
    cm_obj_t a = {0}, b = {0};
    int payload_a = 10, payload_b = 20;
    CAUTEST_EXPECT_NULL(cm_obj_find("no-such-type", "x"));
    CAUTEST_EXPECT_NULL(cm_obj_find_by_type(NULL, "x"));
    CAUTEST_EXPECT_EQ_INT(0, cm_obj_register(&a, &type, "a", &payload_a));
    CAUTEST_EXPECT_EQ_INT(0, cm_obj_register(&b, &type, "b", &payload_b));
    CAUTEST_EXPECT_PTR_EQ(&type, cm_obj_find_type(type.name));
    CAUTEST_EXPECT_PTR_EQ(&payload_a, cm_obj_first(type.name));
    /* p_mem is intentionally not &a: catch accidental reliance on first-member layout. */
    CAUTEST_EXPECT_PTR_EQ(&payload_b, cm_obj_find(type.name, "b"));
    CAUTEST_EXPECT_PTR_EQ(&payload_a, cm_obj_find_by_type(&type, "a"));
    CAUTEST_EXPECT_NULL(cm_obj_find(type.name, "missing"));
    cm_obj_remove(&a);
    CAUTEST_EXPECT_PTR_EQ(&payload_b, cm_obj_first(type.name));
    cm_obj_remove(&b);
    CAUTEST_EXPECT_NULL(cm_obj_first(type.name));
}

CAUTEST_SUITE(cm_obj,
    CAUTEST_CASE_ENTRY(register_find_remove));
