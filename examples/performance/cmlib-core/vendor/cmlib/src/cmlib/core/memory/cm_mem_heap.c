/**
 * \file cm_mem_heap.c
 *
 * \brief Memory heap implement.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-03-18 MeM : first create the file
 * \endinternal
 */
#include <string.h>
#include "cm_mem_heap.h"

//------------------------------------------------------------------------------
// Blk base
//------------------------------------------------------------------------------

//Set blk flag used
static void __blk_used_set(cm_mem_heap_blk_t* p_blk)
{
    p_blk->next_and_flag |= 1;
}

//Set blk flag unused
static void __blk_unused_set(cm_mem_heap_blk_t* p_blk)
{
    p_blk->next_and_flag &= ~1UL;
}

//Check blk is used
static uint8_t __blk_is_used(cm_mem_heap_blk_t* p_blk)
{
    return !!(p_blk->next_and_flag & 1);
}

//Get prev blk
static cm_mem_heap_blk_t* __blk_prev(cm_mem_heap_blk_t* p_blk)
{
    return (cm_mem_heap_blk_t*)(p_blk->prev);
}

//Set prev blk
static void __blk_prev_set(cm_mem_heap_blk_t* p_blk, cm_mem_heap_blk_t* p_prev)
{
    p_blk->prev = (uintptr_t)p_prev;
}

//Get next blk as result uintptr_t
static uintptr_t __blk_next_uintptr(cm_mem_heap_blk_t* p_blk)
{
    return p_blk->next_and_flag & ~1UL;
}

//Get next blk
static cm_mem_heap_blk_t* __blk_next(cm_mem_heap_blk_t* p_blk)
{
    return (cm_mem_heap_blk_t*)__blk_next_uintptr(p_blk);
}

//Set next blk
static void __blk_next_set(cm_mem_heap_blk_t* p_blk, cm_mem_heap_blk_t* p_next)
{
    p_blk->next_and_flag = (uintptr_t)p_next | __blk_is_used(p_blk);
}

//------------------------------------------------------------------------------
// Blk list
//------------------------------------------------------------------------------

//Init blk
static void __blk_node_init(cm_mem_heap_blk_t* p_blk)
{
    p_blk->next_and_flag = p_blk->prev = (uintptr_t)p_blk;
}

//Insert blk after current blk
static void __blk_node_insert(cm_mem_heap_blk_t* p_cur,
                              cm_mem_heap_blk_t* p_blk)
{
    __blk_prev_set(__blk_next(p_cur), p_blk);
    __blk_next_set(p_blk, __blk_next(p_cur));
    __blk_next_set(p_cur, p_blk);
    __blk_prev_set(p_blk, p_cur);
}

//Remove blk from list
static void __blk_node_remove(cm_mem_heap_blk_t* p_blk)
{
    __blk_prev_set(__blk_next(p_blk), __blk_prev(p_blk));
    __blk_next_set(__blk_prev(p_blk), __blk_next(p_blk));

    __blk_prev_set(p_blk, p_blk);
    __blk_next_set(p_blk, p_blk);
}

//------------------------------------------------------------------------------
// Blk size
//------------------------------------------------------------------------------

//Blk all size min
static uint32_t __blk_all_size_min(void)
{
    return sizeof(cm_mem_heap_blk_t) + CM_MEM_HEAP_GROUP_GAP_SIZE;
}

//Blk all size when input data_size
static uint32_t __blk_all_size_from_data_size(uint32_t data_size)
{
    return sizeof(cm_mem_heap_blk_t) +
           CM_ALIGN_UP(data_size, CM_MEM_HEAP_GROUP_GAP_SIZE);
}

//Blk all size
static uint32_t __blk_all_size(cm_mem_heap_blk_t* p_blk)
{
    return __blk_next_uintptr(p_blk) - (uintptr_t)p_blk;
}

//Blk data size
static uint32_t __blk_data_size(cm_mem_heap_blk_t* p_blk)
{
    return __blk_all_size(p_blk) - sizeof(cm_mem_heap_blk_t);
}

//Get blk from data
static cm_mem_heap_blk_t* __blk_from_data(void* p_data)
{
    return (cm_mem_heap_blk_t*)((uintptr_t)p_data - sizeof(cm_mem_heap_blk_t));
}

//Get data from blk
static void* __blk_data(cm_mem_heap_blk_t* p_blk)
{
    return (void*)((uintptr_t)p_blk + sizeof(cm_mem_heap_blk_t));
}

//------------------------------------------------------------------------------
// Free_group_index manage
//------------------------------------------------------------------------------

//Get free_group_index from blk size
static uint32_t __free_group_index_from_blk_size(uint32_t blk_size)
{
    uint32_t data_size = blk_size - sizeof(cm_mem_heap_blk_t);
    return (data_size / CM_MEM_HEAP_GROUP_GAP_SIZE) - 1;
}

//Set free_group_index ready flag
static void __free_group_index_ready_set(cm_mem_heap_t* p_heap, uint32_t index)
{
    p_heap->free_group.flags[index / CM_MEM_HEAP_FLAGS_BIT_LENGTH] |=
        (1UL << (index % CM_MEM_HEAP_FLAGS_BIT_LENGTH));
}

//Clear free_group_index ready flag
static void __free_group_index_ready_clear(cm_mem_heap_t* p_heap,
                                           uint32_t       index)
{
    p_heap->free_group.flags[index / CM_MEM_HEAP_FLAGS_BIT_LENGTH] &=
        ~(1UL << (index % CM_MEM_HEAP_FLAGS_BIT_LENGTH));
}

//Get the first non-zero bit index
static uint32_t __ctz_impl(uintptr_t value)
{
// GNU GCC Compiler
#if defined(__GNUC__)
    return __builtin_ctzl(value);

// for ARMCC Compiler
#elif defined(__CC_ARM)
#if __SIZEOF_SIZE_T__ == 4
    return __clz(__rbit(value));
#elif __SIZEOF_SIZE_T__ == 8
    return __clzll(__rbitll(value));
#else
#error "sizeof(uintptr_t) is not supported"
#endif

// for other compiler
#else
    for (uint32_t i = 0; i < sizeof(uintptr_t) * 8; i++) {
        if (value & (1UL << i)) {
            return i;
        }
    }
    return sizeof(uintptr_t) * 8;
#endif
}

//Find the first min index of free_group
static int __free_group_index_min(cm_mem_heap_t* p_heap, uint32_t index)
{
    uint32_t flags_index = index / CM_MEM_HEAP_FLAGS_BIT_LENGTH;

    //Start from index position
    for (uint32_t i = flags_index; i < CM_ARRAY_COUNT(p_heap->free_group.flags);
         i++) {
        //No free blk in free_group[i]
        if (p_heap->free_group.flags[i] == 0) {
            continue;
        }

        uintptr_t data = p_heap->free_group.flags[i];

        //Clear the bits small than index
        if (i == flags_index) {
            data &= ~((1UL << (index % CM_MEM_HEAP_FLAGS_BIT_LENGTH)) - 1);
            if (data == 0) {
                continue;
            }
        }

        //return the first min index
        return i * CM_MEM_HEAP_FLAGS_BIT_LENGTH + __ctz_impl(data);
    }

    //No free blk in free_group_base
    return -1;
}

//------------------------------------------------------------------------------
// Free blk manage
//------------------------------------------------------------------------------

//Free blk define
typedef struct __free_blk {
    cm_mem_heap_blk_t blk;  //Blk base
    cm_list_t         node; //List node
} __free_blk_t;

//Remove free blk from group
static void __remove_free_from_group(cm_mem_heap_t*     p_heap,
                                     cm_mem_heap_blk_t* p_blk)
{
    __free_blk_t* p_free = (__free_blk_t*)p_blk;
    uint32_t index = __free_group_index_from_blk_size(__blk_all_size(p_blk));

    //Remove free blk from group base, need clear the pointer
    if (index < CM_ARRAY_COUNT(p_heap->free_group.base)) {
        if (p_heap->free_group.base[index] == &p_free->node) {
            if (cm_list_isempty(p_heap->free_group.base[index])) {
                p_heap->free_group.base[index] = CM_NULL;
                __free_group_index_ready_clear(p_heap, index);
            } else {
                p_heap->free_group.base[index] =
                    p_heap->free_group.base[index]->next;
            }
        }
    }

    //Remove free blk from list
    cm_list_remove(&p_free->node);
}

//Find free blk from group more
static cm_mem_heap_blk_t* __find_free_from_group_more(cm_mem_heap_t* p_heap,
                                                      uint32_t       blk_size)
{
    cm_list_t* p_each = p_heap->free_group.more.next;

    //Group more list is sorted, so we can find the first free blk
    while (p_each != &p_heap->free_group.more) {
        if (__blk_all_size(&cm_list_entry(p_each, __free_blk_t, node)->blk) >=
            blk_size) {
            __free_blk_t* p_free = cm_list_entry(p_each, __free_blk_t, node);
            cm_list_remove(&p_free->node);
            return (cm_mem_heap_blk_t*)p_free;
        }
        p_each = p_each->next;
    }

    return CM_NULL;
}

//Find free blk from group
static cm_mem_heap_blk_t* __find_free_from_group(cm_mem_heap_t* p_heap,
                                                 uint32_t       blk_size)
{
    __free_blk_t* p_free    = CM_NULL;
    int           index     = __free_group_index_from_blk_size(blk_size);
    int           min_index = __free_group_index_min(p_heap, index);

    //No free blk in group base, try to find from group more
    if (min_index < 0) {
        return __find_free_from_group_more(p_heap, blk_size);
    }

    //Base index is valid
    CM_ASSERT(min_index >= index);
    CM_ASSERT(p_heap->free_group.base[min_index]);

    //Only one free blk in group base, clear the pointer, clear the flag
    if (cm_list_isempty(p_heap->free_group.base[min_index])) {
        p_free = cm_list_entry(p_heap->free_group.base[min_index],
                               __free_blk_t,
                               node);
        p_heap->free_group.base[min_index] = CM_NULL;
        __free_group_index_ready_clear(p_heap, min_index);

        //Get the next free blk
    } else {
        p_free = cm_list_entry(p_heap->free_group.base[min_index]->prev,
                               __free_blk_t,
                               node);
    }
    cm_list_remove(&p_free->node);

    return (cm_mem_heap_blk_t*)p_free;
}

//Add free blk to group more
static void __add_free_to_group_more(cm_mem_heap_t* p_heap,
                                     __free_blk_t*  p_free)
{
    cm_list_t* p_each = p_heap->free_group.more.next;

    //Find the correct position to insert the free blk
    while (p_each != &p_heap->free_group.more) {
        if (__blk_data_size(&cm_list_entry(p_each, __free_blk_t, node)->blk) >=
            __blk_data_size(&p_free->blk)) {
            break;
        }
        p_each = p_each->next;
    }

    //Add to group more list
    cm_list_insert_tail(p_each, &p_free->node);
}

//Add free blk to group
static void __add_free_to_group(cm_mem_heap_t* p_heap, cm_mem_heap_blk_t* p_blk)
{
    uint32_t index = __free_group_index_from_blk_size(__blk_all_size(p_blk));

    __free_blk_t* p_free = (__free_blk_t*)p_blk;

    //Init free blk node
    cm_list_init(&p_free->node);

    //Add to group more
    if (index >= CM_ARRAY_COUNT(p_heap->free_group.base)) {
        __add_free_to_group_more(p_heap, p_free);
        return;
    }

    //Add to group base
    do {
        if (p_heap->free_group.base[index] == CM_NULL) {
            p_heap->free_group.base[index] = &p_free->node;
            break;
        }

        cm_list_insert_tail(p_heap->free_group.base[index], &p_free->node);
    } while (0);

    //Set the index ready flag
    __free_group_index_ready_set(p_heap, index);
}

//------------------------------------------------------------------------------
// Next is implement
//------------------------------------------------------------------------------
int cm_mem_heap_init(cm_mem_heap_t* p_heap, void* p_buf, uint32_t size)
{
    CM_ASSERT(p_heap);
    CM_ASSERT(p_buf);

    uintptr_t start = (uintptr_t)p_buf;
    uintptr_t end   = start + size;
    start           = CM_ALIGN_UP(start, sizeof(uintptr_t));
    end = CM_ALIGN_DOWN(end - sizeof(cm_mem_heap_blk_t), sizeof(uintptr_t));
    CM_ASSERT((end - start) >=
              (sizeof(cm_mem_heap_blk_t) + CM_MEM_HEAP_GROUP_GAP_SIZE));

    p_heap->used     = 0;
    p_heap->used_max = 0;
    p_heap->size     = end - start;
    p_heap->p_start  = (void*)start;
    p_heap->p_end    = (void*)end;

    //Clear free group
    cm_list_init(&p_heap->free_group.more);
    memset(p_heap->free_group.base, 0, sizeof(p_heap->free_group.base));
    memset(p_heap->free_group.flags, 0, sizeof(p_heap->free_group.flags));

    //Init start(unused max blk) -> end(used)
    __blk_node_init(p_heap->p_start);
    __blk_node_init(p_heap->p_end);
    __blk_used_set(p_heap->p_end);
    __blk_node_insert(p_heap->p_start, p_heap->p_end);

    //Add free blk to group
    __add_free_to_group(p_heap, p_heap->p_start);

    return 0;
}

void* cm_mem_heap_malloc(cm_mem_heap_t* p_heap, uint32_t size)
{
    CM_ASSERT(p_heap);

    cm_mem_heap_blk_t* p_find  = CM_NULL;
    cm_mem_heap_blk_t* p_spilt = CM_NULL;

    if (size == 0 || size > (UINT32_MAX - sizeof(cm_mem_heap_blk_t))) {
        return CM_NULL;
    }

    uint32_t blk_size = __blk_all_size_from_data_size(size);

    do {
        //find unused memory big than need
        p_find = __find_free_from_group(p_heap, blk_size);
        if (!p_find) {
            break;
        }
        __blk_used_set(p_find);

        //Remain is too small, return directly
        if (__blk_all_size(p_find) - blk_size < __blk_all_size_min()) {
            break;
        }

        //Split remain memory to new blk
        p_spilt = (cm_mem_heap_blk_t*)((uint8_t*)p_find + blk_size);
        __blk_node_init(p_spilt);
        __blk_node_insert(p_find, p_spilt);
        __add_free_to_group(p_heap, p_spilt);
    } while (0);

    if (p_find) {
        //Add used
        p_heap->used += __blk_all_size(p_find);

        //Mark used max
        if (p_heap->used > p_heap->used_max) {
            p_heap->used_max = p_heap->used;
        }

        //Return memory
        return __blk_data(p_find);
    }

    return CM_NULL;
}

void cm_mem_heap_free(cm_mem_heap_t* p_heap, void* p_data)
{
    CM_ASSERT(p_heap);
    CM_ASSERT(p_data);

    CM_ASSERT((uintptr_t)p_data > (uintptr_t)p_heap->p_start &&
              (uintptr_t)p_data < (uintptr_t)p_heap->p_end);

    cm_mem_heap_blk_t* p_blk    = __blk_from_data(p_data);
    cm_mem_heap_blk_t* p_next   = __blk_next(p_blk);
    cm_mem_heap_blk_t* p_before = __blk_prev(p_blk);

    CM_ASSERT(__blk_is_used(p_blk));

    do {
        __blk_unused_set(p_blk);
        p_heap->used -= __blk_all_size(p_blk);

        // 先检查是否可以与前面的块合并
        if (p_before != p_heap->p_end && !__blk_is_used(p_before)) {
            __remove_free_from_group(p_heap, p_before);
            __blk_node_remove(p_blk);
            p_blk = p_before; // 更新p_blk为合并后的块
        }

        // 再检查是否可以与后面的块合并
        if (p_next != p_heap->p_end && !__blk_is_used(p_next)) {
            __remove_free_from_group(p_heap, p_next);
            __blk_node_remove(p_next);
            p_next = __blk_next(p_blk); // 更新p_next
        }

        // 最后将合并后的块添加到free_group
        __add_free_to_group(p_heap, p_blk);
    } while (0);
}

void* cm_mem_heap_realloc(cm_mem_heap_t* p_heap, void* p_data, uint32_t newsize)
{
    CM_ASSERT(p_heap);

    if (newsize > (UINT32_MAX - sizeof(cm_mem_heap_blk_t))) {
        return CM_NULL;
    }

    //NULL, malloc directly
    if (p_data == CM_NULL) {
        return cm_mem_heap_malloc(p_heap, newsize);
    }

    CM_ASSERT((uintptr_t)p_data > (uintptr_t)p_heap->p_start &&
              (uintptr_t)p_data < (uintptr_t)p_heap->p_end);

    cm_mem_heap_blk_t* p_blk  = __blk_from_data(p_data);
    cm_mem_heap_blk_t* p_next = __blk_next(p_blk);

    //size = 0, free the memory
    if (newsize == 0) {
        cm_mem_heap_free(p_heap, p_data);
        return CM_NULL;
    }

    //Calc new blk size
    uint32_t new_blk_size = __blk_all_size_from_data_size(newsize);

    //Enough size on this blk, try to split or return directly
    if (new_blk_size <= __blk_all_size(p_blk)) {
        //Blk can split
        if (__blk_all_size(p_blk) - new_blk_size >= __blk_all_size_min()) {
            //Reduce used memory size
            p_heap->used -= __blk_all_size(p_blk);

            //Split blk
            cm_mem_heap_blk_t* p_split =
                (cm_mem_heap_blk_t*)((uint8_t*)p_blk + new_blk_size);
            __blk_node_init(p_split);
            __blk_node_insert(p_blk, p_split);

            //Because the split blk is free, so try to merge with next block
            if (p_next != p_heap->p_end && !__blk_is_used(p_next)) {
                __remove_free_from_group(p_heap, p_next);
                __blk_node_remove(p_next);
            }

            //Add split blk to free group
            __add_free_to_group(p_heap, p_split);

            //Update used memory size
            p_heap->used += __blk_all_size(p_blk);
        }
        return p_data;
    }

    //next blk is last or next block is used or next block size is not enough
    // malloc new memory and copy old data to new memory
    if (p_next == p_heap->p_end || __blk_is_used(p_next) ||
        __blk_all_size(p_blk) + __blk_all_size(p_next) < new_blk_size) {
        void* p_new = cm_mem_heap_malloc(p_heap, newsize);

        //failed, return NULL, keep old memory
        if (!p_new) {
            return CM_NULL;
        }

        //copy old data to new memory and free old memory
        memcpy(p_new, p_data, __blk_data_size(p_blk));
        cm_mem_heap_free(p_heap, p_data);
        return p_new;
    }

    do {
        //sub this block size
        p_heap->used -= __blk_all_size(p_blk);

        //merge next block
        __remove_free_from_group(p_heap, p_next);
        __blk_node_remove(p_next);

        //Remain is too small, return directly
        if (__blk_all_size(p_blk) - new_blk_size < __blk_all_size_min()) {
            break;
        }

        //split remain memory to new blk
        p_next = (cm_mem_heap_blk_t*)((uint8_t*)p_blk + new_blk_size);
        __blk_node_init(p_next);
        __blk_node_insert(p_blk, p_next);
        __add_free_to_group(p_heap, p_next);
    } while (0);

    //Add used
    p_heap->used += __blk_all_size(p_blk);

    //Mark used max
    if (p_heap->used > p_heap->used_max) {
        p_heap->used_max = p_heap->used;
    }

    return p_data;
}

void cm_mem_heap_info(cm_mem_heap_t* p_heap,
                      int            (*pfn_print)(const char* fmt, ...))
{
    pfn_print("\nSize info:\n");
    pfn_print("---------------------\n");
    pfn_print("Size     : %d\n", p_heap->size);
    pfn_print("Used     : %d\n", p_heap->used);
    pfn_print("Used_max : %d\n", p_heap->used_max);
    pfn_print("---------------------\n");
}

//------------------------------------------------------------------------------
// Debug
//------------------------------------------------------------------------------
static void __print_line(uint32_t count, int (*pfn_print)(const char* fmt, ...))
{
    uint32_t i = 0;
    for (i = 0; i < count - 10; i += 10) {
        pfn_print("----------");
    }
    for (; i < count; i++) {
        pfn_print("-");
    }
    pfn_print("\n");
}

void cm_mem_heap_dump(cm_mem_heap_t* p_heap,
                      int            (*pfn_print)(const char* fmt, ...))
{
    //Size info
    pfn_print("\nSize info:\n");
    pfn_print("---------------------\n");
    pfn_print("Size     : %d\n", p_heap->size);
    pfn_print("Used     : %d\n", p_heap->used);
    pfn_print("Used_max : %d\n", p_heap->used_max);
    pfn_print("---------------------\n");

    //All Block info
    pfn_print("\nAll Block info:\n");
    pfn_print("----------------------------------------------------\n");
    pfn_print("      blk             size      data_size   is_used \n");
    pfn_print("----------------------------------------------------\n");
    // pfn_print("0x0000000000000000  0x00000000  0x00000000  unused  \n");

    cm_mem_heap_blk_t* p_blk = p_heap->p_start;
    while (p_blk != p_heap->p_end) {
        pfn_print("0x%016lx  0x%08x  0x%08x  %s\n",
                  p_blk,
                  __blk_all_size(p_blk),
                  __blk_data_size(p_blk),
                  __blk_is_used(p_blk) ? "used  " : "unused");
        p_blk = __blk_next(p_blk);
    }
    pfn_print("----------------------------------------------------\n");

    //Flags info
    pfn_print("\nFree flags:\n");
    __print_line(11 + CM_MEM_HEAP_FLAGS_BIT_LENGTH / 4 * 5, pfn_print);
    pfn_print("           ");
    for (uint32_t i = 0; i < CM_MEM_HEAP_FLAGS_BIT_LENGTH; i += 4) {
        pfn_print("%02d   ", i);
    }
    pfn_print("\n");
    __print_line(11 + CM_MEM_HEAP_FLAGS_BIT_LENGTH / 4 * 5, pfn_print);
    for (uint32_t i = 0; i < CM_ARRAY_COUNT(p_heap->free_group.flags); i++) {
        pfn_print("[%08d] ", i * CM_MEM_HEAP_FLAGS_BIT_LENGTH);
        for (uint32_t j = 0; j < CM_MEM_HEAP_FLAGS_BIT_LENGTH; j += 4) {
            pfn_print("%d%d%d%d ",
                      (p_heap->free_group.flags[i] >> (j + 0)) & 1,
                      (p_heap->free_group.flags[i] >> (j + 1)) & 1,
                      (p_heap->free_group.flags[i] >> (j + 2)) & 1,
                      (p_heap->free_group.flags[i] >> (j + 3)) & 1);
        }
        pfn_print("\n");
    }
    __print_line(11 + CM_MEM_HEAP_FLAGS_BIT_LENGTH / 4 * 5, pfn_print);

    //Group info
    for (uint32_t i = 0; i < CM_ARRAY_COUNT(p_heap->free_group.base); i++) {
        if (p_heap->free_group.base[i] != CM_NULL) {
            cm_list_t* p_node = p_heap->free_group.base[i];
            pfn_print("\n");
            pfn_print("Free[0x%08x]---------------------------\n",
                      (i + 1) * CM_MEM_HEAP_GROUP_GAP_SIZE);
            // pfn_print("0x0000000000000000  0x00000000  0x00000000 \n");
            do {
                __free_blk_t* p_free =
                    cm_list_entry(p_node, __free_blk_t, node);
                pfn_print("0x%016x  0x%08x  0x%08x\n",
                          (uintptr_t)p_free,
                          __blk_all_size(&p_free->blk),
                          __blk_data_size(&p_free->blk));
                p_node = p_node->next;
            } while (p_node != p_heap->free_group.base[i]);
            pfn_print("-------------------------------------------\n");
        }
    }

    if (!cm_list_isempty(&p_heap->free_group.more)) {
        pfn_print("\n");
        pfn_print("Free[more]---------------------------------\n");
        __free_blk_t* p_each = CM_NULL;
        cm_list_foreach(p_each, &p_heap->free_group.more, __free_blk_t, node)
        {
            pfn_print("0x%016x  0x%08x  0x%08x\n",
                      (uintptr_t)p_each,
                      __blk_all_size(&p_each->blk),
                      __blk_data_size(&p_each->blk));
        }
        pfn_print("-------------------------------------------\n");
    }
}

//end file
