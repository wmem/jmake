/**
 * \file cm_malloc.h
 *
 * \brief Memory heap interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-03-18 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_MALLOC_H_
#define __CM_MALLOC_H_

#include "cm_def.h"
#include "cm_compiler.h"

/** \brief Memory malloc interface */
typedef struct cm_malloc {
    void* (*pfn_malloc)(void* p_heap, uint32_t size);
    void* (*pfn_realloc)(void* p_heap, void* p_data, uint32_t newsize);
    void  (*pfn_free)(void* p_heap, void* p_data);
} cm_malloc_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Allocate memory
 * \param[in] p_heap : pointer to heap
 * \param[in] size   : size of memory to allocate
 * \return pointer to allocated memory
 */
cm_static_inline void* cm_malloc(cm_malloc_t* p_heap, uint32_t size)
{
    return p_heap->pfn_malloc(p_heap, size);
}

/**
 * \brief Free memory
 * \param[in] p_heap : pointer to heap
 * \param[in] p_data : pointer to memory to free
 * \return None
 */
cm_static_inline void cm_free(cm_malloc_t* p_heap, void* p_data)
{
    CM_ASSERT(p_heap->pfn_free);
    p_heap->pfn_free(p_heap, p_data);
}

/**
 * \brief Reallocate memory
 * \param[in] p_heap : pointer to heap
 * \param[in] p_data : pointer to memory to reallocate
 * \param[in] newsize : new size of memory(if 0, free the memory)
 * \return pointer to reallocated memory
 */
cm_static_inline void*
cm_realloc(cm_malloc_t* p_heap, void* p_data, uint32_t newsize)
{
    CM_ASSERT(p_heap->pfn_free);

    if (!p_heap->pfn_realloc) {
        p_heap->pfn_free(p_heap, p_data);
        return cm_malloc(p_heap, newsize);
    }

    return p_heap->pfn_realloc(p_heap, p_data, newsize);
}

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_MALLOC_H_
