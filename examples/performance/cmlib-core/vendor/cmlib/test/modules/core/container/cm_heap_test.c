#include "test_common.h"
#include "cm_heap.h"

struct heap_item {
    cm_heap_elm_t node;
    int value;
};
static int heap_compare(cm_heap_elm_t* a, cm_heap_elm_t* b)
{
    int x = cm_heap_elm2data(a, struct heap_item, node)->value;
    int y = cm_heap_elm2data(b, struct heap_item, node)->value;
    return (x > y) - (x < y);
}

CAUTEST_CASE(min_and_max_ordering)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    const int values[] = {7, -2, 9, 0, 7, 1, 100, -5};
    for (unsigned big = 0; big <= 1; ++big) {
        cm_heap_t h;
        void* storage[8];
        struct heap_item items[8];
        cm_heap_init(&h, (uint8_t)big, storage, 8, heap_compare);
        CAUTEST_EXPECT_NULL(cm_heap_head(&h));
        CAUTEST_EXPECT_NULL(cm_heap_pop(&h));
        for (unsigned i = 0; i < 8; ++i) {
            items[i].node.index = -1;
            items[i].value = values[i];
            CAUTEST_EXPECT_EQ_INT(0, cm_heap_push(&h, &items[i].node));
            CAUTEST_EXPECT_TRUE(cm_heap_exist(&h, &items[i].node));
        }
        CAUTEST_EXPECT_TRUE(cm_heap_full(&h));
        CAUTEST_EXPECT_EQ_U32(8, h.count_max);
        int previous = big ? INT_MAX : INT_MIN;
        for (unsigned i = 0; i < 8; ++i) {
            cm_heap_elm_t* node = cm_heap_pop(&h);
            CAUTEST_ASSERT_NOT_NULL(node);
            int value = cm_heap_elm2data(node, struct heap_item, node)->value;
            CAUTEST_EXPECT_TRUE(big ? value <= previous : value >= previous);
            previous = value;
            CAUTEST_EXPECT_FALSE(cm_heap_exist(&h, node));
        }
        CAUTEST_EXPECT_NULL(cm_heap_head(&h));
    }
}

CAUTEST_CASE(reject_duplicate_full_and_foreign_remove)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_heap_t h;
    void* storage[1];
    struct heap_item a = {{-1}, 1}, b = {{-1}, 2};
    cm_heap_init(&h, 0, storage, 1, heap_compare);
    CAUTEST_EXPECT_EQ_INT(0, cm_heap_push(&h, &a.node));
    CAUTEST_EXPECT_EQ_INT(-1, cm_heap_push(&h, &a.node));
    CAUTEST_EXPECT_EQ_INT(-1, cm_heap_push(&h, &b.node));
    CAUTEST_EXPECT_EQ_INT(-1, cm_heap_remove(&h, &b.node));
    CAUTEST_EXPECT_EQ_U32(1, h.count);
}

CAUTEST_CASE(remove_middle_and_reinsert)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_heap_t h;
    void* storage[5];
    struct heap_item items[5];
    cm_heap_init(&h, 0, storage, 5, heap_compare);
    for (int i = 0; i < 5; ++i) {
        items[i].node.index = -1;
        items[i].value = i;
        cm_heap_push(&h, &items[i].node);
    }
    CAUTEST_EXPECT_EQ_INT(0, cm_heap_remove(&h, &items[2].node));
    CAUTEST_EXPECT_EQ_INT(-1, items[2].node.index);
    CAUTEST_EXPECT_EQ_U32(4, h.count);
    CAUTEST_EXPECT_EQ_INT(0, cm_heap_push(&h, &items[2].node));
    for (int i = 0; i < 5; ++i) {
        cm_heap_elm_t* n = cm_heap_pop(&h);
        CAUTEST_ASSERT_NOT_NULL(n);
        CAUTEST_EXPECT_EQ_INT(i, cm_heap_elm2data(n, struct heap_item, node)->value);
    }
}

CAUTEST_CASE(last_pop_marks_element_detached)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    cm_heap_t h;
    void* storage[1];
    struct heap_item item = {{-1}, 42};
    cm_heap_init(&h, 0, storage, 1, heap_compare);
    cm_heap_push(&h, &item.node);
    CAUTEST_EXPECT_PTR_EQ(&item.node, cm_heap_pop(&h));
    CAUTEST_EXPECT_EQ_INT(-1, item.node.index);
}


CAUTEST_CASE(random_remove_preserves_indexes_and_order)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    uint32_t seed=87;
    for (unsigned big=0;big<=1;++big) {
        cm_heap_t h; void* storage[16]; struct heap_item items[16];
        cm_heap_init(&h,(uint8_t)big,storage,16,heap_compare);
        for (unsigned i=0;i<16;++i) { items[i].node.index=-1; items[i].value=(int)i; }
        for (unsigned step=0;step<2000;++step) {
            unsigned index=test_random(&seed)%16;
            if (items[index].node.index>=0) {
                CAUTEST_ASSERT_EQ_INT(0,cm_heap_remove(&h,&items[index].node));
                CAUTEST_ASSERT_EQ_INT(-1,items[index].node.index);
            } else CAUTEST_ASSERT_EQ_INT(0,cm_heap_push(&h,&items[index].node));
            unsigned active=0; int best=big ? INT_MIN : INT_MAX;
            for (unsigned i=0;i<16;++i) if (items[i].node.index>=0) {
                ++active; int v=items[i].value;
                if (big ? v>best : v<best) best=v;
                CAUTEST_ASSERT_PTR_EQ(&items[i].node,h.p_buf[items[i].node.index]);
            }
            CAUTEST_ASSERT_EQ_U32(active,h.count);
            if (active) CAUTEST_ASSERT_EQ_INT(best,cm_heap_elm2data(cm_heap_head(&h),struct heap_item,node)->value);
        }
        while (h.count) { cm_heap_elm_t* n=cm_heap_pop(&h); CAUTEST_ASSERT_EQ_INT(-1,n->index); }
    }
}

CAUTEST_SUITE(cm_heap,
    CAUTEST_CASE_ENTRY(min_and_max_ordering),
    CAUTEST_CASE_ENTRY(reject_duplicate_full_and_foreign_remove),
    CAUTEST_CASE_ENTRY(remove_middle_and_reinsert),
    CAUTEST_CASE_ENTRY(last_pop_marks_element_detached),
    CAUTEST_CASE_ENTRY(random_remove_preserves_indexes_and_order));
