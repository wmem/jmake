#include "test_common.h"
#include "cm_list.h"
#include "cm_hlist.h"

struct list_item {
    int value;
    cm_list_t node;
};
static int list_compare(cm_list_t* a, cm_list_t* b)
{
    int x = cm_list_entry(a, struct list_item, node)->value;
    int y = cm_list_entry(b, struct list_item, node)->value;
    return (x > y) - (x < y);
}
static uint8_t list_matches(cm_list_t* node, void* arg)
{
    return cm_list_entry(node, struct list_item, node)->value == *(int*)arg;
}

CAUTEST_CASE(insert_remove_links)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_list_t head, a, b, c;
    cm_list_init(&head);
    cm_list_init(&a);
    cm_list_init(&b);
    cm_list_init(&c);
    CAUTEST_EXPECT_TRUE(cm_list_isempty(&head));
    cm_list_insert_first(&head, &b);
    cm_list_insert_before(&b, &a);
    cm_list_insert_after(&b, &c);
    CAUTEST_EXPECT_PTR_EQ(&a, head.next);
    CAUTEST_EXPECT_PTR_EQ(&c, head.prev);
    CAUTEST_EXPECT_PTR_EQ(&b, a.next);
    CAUTEST_EXPECT_PTR_EQ(&b, c.prev);
    cm_list_remove(&b);
    CAUTEST_EXPECT_PTR_EQ(&c, a.next);
    CAUTEST_EXPECT_PTR_EQ(&a, c.prev);
    CAUTEST_EXPECT_TRUE(cm_list_isempty(&b));
    cm_list_remove(&a);
    cm_list_remove(&c);
    CAUTEST_EXPECT_TRUE(cm_list_isempty(&head));
}

CAUTEST_CASE(sorted_insert_and_find)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_list_t head;
    struct list_item items[5];
    const int values[] = {5, 1, 3, 3, 2};
    for (int descending = 0; descending < 2; ++descending) {
        cm_list_init(&head);
        for (unsigned i = 0; i < 5; ++i) {
            items[i].value = values[i];
            cm_list_init(&items[i].node);
            if (descending) cm_list_max_insert(&head, &items[i].node, list_compare);
            else cm_list_min_insert(&head, &items[i].node, list_compare);
        }
        cm_list_t* node = head.next;
        int previous = descending ? INT_MAX : INT_MIN;
        unsigned count = 0;
        while (node != &head && count < 6) {
            int value = cm_list_entry(node, struct list_item, node)->value;
            CAUTEST_EXPECT_TRUE(descending ? previous >= value : previous <= value);
            previous = value;
            node = node->next;
            ++count;
        }
        CAUTEST_EXPECT_EQ_INT(5, count);
        int target = 2;
        CAUTEST_EXPECT_PTR_EQ(&items[4].node, cm_list_find(&head, list_matches, &target));
        target = 99;
        CAUTEST_EXPECT_NULL(cm_list_find(&head, list_matches, &target));
    }
}

CAUTEST_CASE(hlist_all_positions)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_hlist_head_t head;
    cm_hlist_node_t a = {0}, b = {0}, c = {0}, d = {0};
    cm_hlist_head_init(&head);
    CAUTEST_EXPECT_TRUE(cm_hlist_is_empty(&head));
    cm_hlist_add(&head, &b);
    cm_hlist_insert_before(&b, &a);
    cm_hlist_insert_after(&b, &c);
    cm_hlist_add(&head, &d);
    CAUTEST_EXPECT_PTR_EQ(&d, head.p_first);
    cm_hlist_remove(&b);
    CAUTEST_EXPECT_PTR_EQ(&c, a.p_next);
    CAUTEST_EXPECT_PTR_EQ(&a.p_next, c.pp_prev_next);
    cm_hlist_remove(&d);
    CAUTEST_EXPECT_PTR_EQ(&a, head.p_first);
    cm_hlist_remove(&c);
    cm_hlist_remove(&a);
    CAUTEST_EXPECT_TRUE(cm_hlist_is_empty(&head));
    CAUTEST_EXPECT_NULL(a.pp_prev_next);
}

CAUTEST_SUITE(cm_list,
    CAUTEST_CASE_ENTRY(insert_remove_links),
    CAUTEST_CASE_ENTRY(sorted_insert_and_find),
    CAUTEST_CASE_ENTRY(hlist_all_positions));
