/**
 * \file cm_mem_pool.c
 *
 * \brief Memory Pool implement.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_def.h"
#include "cm_mem_pool.h"

int cm_mem_pool_init(cm_mem_pool_t* p_pool,
                     void*          p_buf,
                     uint32_t       pool_size,
                     uint32_t       elm_size)
{
    if (elm_size < sizeof(cm_list_t)) {
        elm_size = sizeof(cm_list_t);
    }

    p_pool->capacity  = pool_size / elm_size;
    p_pool->count     = 0;
    p_pool->count_max = 0;

    cm_list_init(&p_pool->head_free);
    cm_list_t* p_node = p_buf;
    for (uint32_t i = 0; i < p_pool->capacity; i++) {
        cm_list_insert_tail(&p_pool->head_free, p_node);
        p_node = (cm_list_t*)((uint8_t*)p_node + elm_size);
    }

    return 0;
}

int cm_mem_pool_free(cm_mem_pool_t* p_pool, void* p_mem)
{
    cm_list_t* p_node = p_mem;
    cm_list_insert_tail(&p_pool->head_free, p_node);
    p_pool->count -= 1;

    return 0;
}

void* cm_mem_pool_malloc(cm_mem_pool_t* p_pool)
{
    cm_list_t* p_node = CM_NULL;

    if (cm_list_isempty(&p_pool->head_free)) {
        return CM_NULL;
    }

    p_node = cm_list_first(&p_pool->head_free);
    cm_list_remove(p_node);
    p_pool->count += 1;
    if (p_pool->count > p_pool->count_max) {
        p_pool->count_max = p_pool->count;
    }

    return p_node;
}

//end file
