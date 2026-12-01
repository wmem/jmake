/**
 * \file cm_heap.c
 *
 * \brief Heap struct implement.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_def.h"
#include "cm_heap.h"

static void __swap(cm_heap_t* p_heap, uint32_t a, uint32_t b)
{
    //swap pointer
    cm_heap_elm_t* tmp = p_heap->p_buf[a];
    p_heap->p_buf[a]   = p_heap->p_buf[b];
    p_heap->p_buf[b]   = tmp;

    //swap index
    p_heap->p_buf[a]->index = a;
    p_heap->p_buf[b]->index = b;

    return;
}

static void __adj_up(cm_heap_t* p_heap, uint32_t index)
{
    uint32_t child  = index;
    uint32_t parent = (child - 1) / 2;

    //when the child is 0, operate is finished
    while (child > 0) {
        //if child small then father, swap them, or break operate is finished
        if ((p_heap->pfn_cmp(p_heap->p_buf[child], p_heap->p_buf[parent]) > 0 &&
             p_heap->big_flag) ||
            (p_heap->pfn_cmp(p_heap->p_buf[child], p_heap->p_buf[parent]) < 0 &&
             !p_heap->big_flag)) {
            __swap(p_heap, child, parent);
        } else {
            break;
        }

        child  = parent;
        parent = (child - 1) / 2;
    }
}

static void __adj_down(cm_heap_t* p_heap, uint32_t index)
{
    uint32_t parent = index;
    uint32_t child  = parent * 2 + 1;

    while (child < p_heap->count) {
        if (child + 1 < p_heap->count) {
            if ((p_heap->pfn_cmp(p_heap->p_buf[child],
                                 p_heap->p_buf[child + 1]) < 0 &&
                 p_heap->big_flag) ||
                (p_heap->pfn_cmp(p_heap->p_buf[child],
                                 p_heap->p_buf[child + 1]) > 0 &&
                 !p_heap->big_flag)) {
                child = child + 1;
            }
        }

        if ((p_heap->pfn_cmp(p_heap->p_buf[parent], p_heap->p_buf[child]) < 0 &&
             p_heap->big_flag) ||
            (p_heap->pfn_cmp(p_heap->p_buf[parent], p_heap->p_buf[child]) > 0 &&
             !p_heap->big_flag)) {
            __swap(p_heap, parent, child);
        } else {
            break;
        }

        parent = child;
        child  = parent * 2 + 1;
    }

    return;
}

uint8_t cm_heap_exist(cm_heap_t* p_heap, cm_heap_elm_t* p_elm)
{
    if (p_elm->index >= 0 && (uint32_t)p_elm->index < p_heap->count &&
        p_heap->p_buf[p_elm->index] == p_elm) {
        return 1;
    }
    return 0;
}

int cm_heap_remove(cm_heap_t* p_heap, cm_heap_elm_t* p_elm)
{
    CM_ASSERT(p_heap);

    int index = p_elm->index;
    if (index < 0 || (uint32_t)index >= p_heap->count ||
        p_heap->p_buf[index] != p_elm) {
        return -1;
    }

    p_heap->count--;
    p_elm->index = -1;
    if ((uint32_t)index == p_heap->count) {
        p_heap->p_buf[p_heap->count] = CM_NULL;
        return 0;
    }

    p_heap->p_buf[index] = p_heap->p_buf[p_heap->count];
    p_heap->p_buf[index]->index = index;
    p_heap->p_buf[p_heap->count] = CM_NULL;
    if (index > 0) {
        uint32_t parent = ((uint32_t)index - 1) / 2;
        int cmp = p_heap->pfn_cmp(p_heap->p_buf[index], p_heap->p_buf[parent]);
        if ((cmp > 0 && p_heap->big_flag) || (cmp < 0 && !p_heap->big_flag)) {
            __adj_up(p_heap, (uint32_t)index);
            return 0;
        }
    }
    __adj_down(p_heap, (uint32_t)index);

    return 0;
}

uint8_t cm_heap_full(cm_heap_t* p_heap)
{
    CM_ASSERT(p_heap);
    return (p_heap->count == p_heap->capacity);
}

cm_heap_elm_t* cm_heap_head(cm_heap_t* p_heap)
{
    CM_ASSERT(p_heap);
    if (p_heap->count == 0) {
        return CM_NULL;
    }

    return p_heap->p_buf[0];
}

cm_heap_elm_t* cm_heap_pop(cm_heap_t* p_heap)
{
    CM_ASSERT(p_heap);
    if (p_heap->count == 0) {
        return CM_NULL;
    }

    cm_heap_elm_t* p_ret = p_heap->p_buf[0];
    cm_heap_remove(p_heap, p_ret);

    return p_ret;
}

int cm_heap_push(cm_heap_t* p_heap, cm_heap_elm_t* p_elm)
{
    CM_ASSERT(p_heap);
    CM_ASSERT(p_elm);

    if (cm_heap_exist(p_heap, p_elm)) {
        return -1;
    }

    if (p_heap->count >= p_heap->capacity) {
        return -1;
    }

    p_elm->index                  = p_heap->count;
    p_heap->p_buf[p_heap->count]  = p_elm;
    p_heap->count                += 1;
    __adj_up(p_heap, p_heap->count - 1);
    if (p_heap->count > p_heap->count_max) {
        p_heap->count_max = p_heap->count;
    }

    return 0;
}

int cm_heap_init(cm_heap_t*    p_heap,
                 uint8_t       big_heap,
                 void**        p_buf,
                 uint32_t      max_count,
                 cm_heap_cmp_t pfn_cmp)
{
    CM_ASSERT(p_heap);
    CM_ASSERT(p_buf);
    CM_ASSERT(max_count);

    p_heap->capacity  = max_count;
    p_heap->count     = 0;
    p_heap->count_max = 0;
    p_heap->p_buf     = (void*)p_buf;

    p_heap->big_flag = big_heap;
    p_heap->pfn_cmp  = pfn_cmp;

    return 0;
}

//end file
