/**
 * \file cm_mem_heap.h
 *
 * \brief Memory heap interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-03-18 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_MEM_HEAP_H_
#define __CM_MEM_HEAP_H_

#include <stdint.h>
#include "cm_def.h"
#include "cm_list.h"

//Free group gap size
#ifndef CM_MEM_HEAP_GROUP_GAP_SIZE
#define CM_MEM_HEAP_GROUP_GAP_SIZE 32
#endif

//Free group base max size
#ifndef CM_MEM_HEAP_GROUP_BASE_MAX
#define CM_MEM_HEAP_GROUP_BASE_MAX 4096
#endif

CM_STATIC_ASSERT(CM_MEM_HEAP_GROUP_GAP_SIZE % sizeof(uintptr_t) == 0,
                 CM_MEM_HEAP_GROUP_GAP_SIZE_error);
CM_STATIC_ASSERT(CM_MEM_HEAP_GROUP_BASE_MAX % CM_MEM_HEAP_GROUP_GAP_SIZE == 0,
                 CM_MEM_HEAP_GROUP_MAX_SIZE_error);

//Free group count
#define CM_MEM_HEAP_GROUP_COUNT \
    (CM_MEM_HEAP_GROUP_BASE_MAX / CM_MEM_HEAP_GROUP_GAP_SIZE - 1)

// Flags bit length
#define CM_MEM_HEAP_FLAGS_BIT_LENGTH (sizeof(uintptr_t) * 8)

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Memory heap block */
typedef struct cm_mem_heap_blk {
    uintptr_t next_and_flag; //Pointer to next block and save used flag
    uintptr_t prev;          //Pointer to previous block
} cm_mem_heap_blk_t;

/** \brief Memory heap struct */
typedef struct cm_mem_heap {
    uint32_t size;
    uint32_t used;
    uint32_t used_max;

    //First blk
    cm_mem_heap_blk_t* p_start;

    //Last blk(used)
    cm_mem_heap_blk_t* p_end;

    //Free blk manager
    struct {
        uintptr_t
            flags[CM_MEM_HEAP_GROUP_COUNT / CM_MEM_HEAP_FLAGS_BIT_LENGTH + 1];
        cm_list_t* base[CM_MEM_HEAP_GROUP_COUNT]; //32,64,96,128...
        cm_list_t  more; //more than CM_MEM_HEAP_GROUP_BASE_MAX
    } free_group;
} cm_mem_heap_t;

/**
 * \brief Init a memory heap
 * \param[in] p_heap : Pointer to heap Memory
 * \param[in] p_buf  : Memory buffer for heap
 * \param[in] size   : Memory buffer size
 * \return 0 Init OK
 */
int cm_mem_heap_init(cm_mem_heap_t* p_heap, void* p_buf, uint32_t size);

/**
 * \brief Malloc from memory heap
 * \param[in] p_heap : Pointer to heap Memory
 * \param[in] size   : Malloc buffer size
 * \return if NULL, malloc is failed
 */
void* cm_mem_heap_malloc(cm_mem_heap_t* p_heap, uint32_t size);

/**
 * \brief Free a memory to heap
 * \param[in] p_heap : Pointer to heap Memory
 * \param[in] p_data : Pointer to memory from malloc
 * \return None
 */
void cm_mem_heap_free(cm_mem_heap_t* p_heap, void* p_data);

/**
 * \brief Realloc memory from heap
 * \param[in] p_heap  : Pointer to heap
 * \param[in] p_data  : Source buffer
 * \param[in] newsize : New size(if 0, free the memory)
 * \return Pointer to memory realloc, if NULL, failed, p_data keep used
 */
void* cm_mem_heap_realloc(cm_mem_heap_t* p_heap,
                          void*          p_data,
                          uint32_t       newsize);

/**
 * \brief Get memory heap info
 * \param[in] p_heap    : Pointer to heap
 * \param[in] pfn_print : Print function
 * \return None
 */
void cm_mem_heap_info(cm_mem_heap_t* p_heap,
                      int            (*pfn_print)(const char* fmt, ...));

/**
 * \brief Dump memory heap
 * \param[in] p_heap    : Pointer to heap
 * \param[in] pfn_print : Print function
 * \return None
 */
void cm_mem_heap_dump(cm_mem_heap_t* p_heap,
                      int            (*pfn_print)(const char* fmt, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_MEM_HEAP_H_
