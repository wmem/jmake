#include "test_common.h"
#include "cm_hlist.h"

struct item { int value; cm_hlist_node_t node; };

CAUTEST_CASE(all_positions_and_safe_iteration)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CM_HLIST_DEF(head);
    struct item a = {.value = 1}, b = {.value = 2}, c = {.value = 3}, d = {.value = 4};
    CAUTEST_EXPECT_TRUE(cm_hlist_is_empty(&head));
    cm_hlist_add(&head, &b.node);
    cm_hlist_insert_before(&b.node, &a.node);
    cm_hlist_insert_after(&b.node, &d.node);
    cm_hlist_insert_after(&b.node, &c.node);
    int expected = 1;
    struct item* each;
    cm_hlist_foreach(each, &head, struct item, node) {
        CAUTEST_ASSERT_TRUE(expected <= 4);
        CAUTEST_EXPECT_EQ_INT(expected++, each->value);
        CAUTEST_EXPECT_PTR_EQ(&each->node, *each->node.pp_prev_next);
    }
    CAUTEST_EXPECT_EQ_INT(5, expected);
    cm_hlist_remove(&b.node);
    CAUTEST_EXPECT_PTR_EQ(&c.node, a.node.p_next);
    CAUTEST_EXPECT_PTR_EQ(&a.node.p_next, c.node.pp_prev_next);
    cm_hlist_remove(&a.node);
    cm_hlist_remove(&d.node);
    cm_hlist_remove(&c.node);
    CAUTEST_EXPECT_TRUE(cm_hlist_is_empty(&head));
    CAUTEST_EXPECT_NULL(cm_hlist_entry_safe(NULL, struct item, node));
    cm_hlist_head_init(&head);
    cm_hlist_add(&head, &b.node);
    CAUTEST_EXPECT_PTR_EQ(&b, cm_hlist_entry(head.p_first, struct item, node));
    cm_hlist_remove(&b.node);
}

CAUTEST_SUITE(cm_hlist,
    CAUTEST_CASE_ENTRY(all_positions_and_safe_iteration));
