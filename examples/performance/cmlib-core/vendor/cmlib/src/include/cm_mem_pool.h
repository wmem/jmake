/**
 * \file cm_mem_pool.h
 *
 * \brief Memory Pool interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_MEM_POOL_H_
#define __CM_MEM_POOL_H_

#include "cm_list.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Memory pool struct */
typedef struct cm_mem_pool {
    cm_list_t head_free;
    uint32_t  count;
    uint32_t  count_max;
    uint32_t  capacity;
} cm_mem_pool_t;

/**
 * \brief Init a memory pool
 * \param[in] p_pool    Pointer to pool Memory
 * \param[in] p_buf     Memory buffer for pool
 * \param[in] pool_size Memory buffer size
 * \param[in] elm_size  Block size
 * \return 0 Init OK
 */
int cm_mem_pool_init(cm_mem_pool_t* p_pool,
                     void*          p_buf,
                     uint32_t       pool_size,
                     uint32_t       elm_size);

/**
 * \brief Free a block to pool
 * \param[in] p_pool Pointer to pool Memory
 * \param[in] p_mem  Pointer to block Buffer
 * \return None
 */
int cm_mem_pool_free(cm_mem_pool_t* p_pool, void* p_mem);

/**
 * \brief Malloc a block from memory pool
 * \param[in] p_pool Pointer to pool Memory
 * \return Block pointer, if NULL, malloc is failed
 */
void* cm_mem_pool_malloc(cm_mem_pool_t* p_pool);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_MEM_POOL_H_
