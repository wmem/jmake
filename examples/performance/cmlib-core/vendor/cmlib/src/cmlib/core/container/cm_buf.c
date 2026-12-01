/**
 * \file cm_buf.h
 *
 * \brief Buffer data interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_def.h"
#include "cm_buf.h"

int cm_buf_init(cm_buf_t* p_dev, void* p_buf, uint32_t size)
{
    CM_ASSERT(p_dev);
    CM_ASSERT(p_buf);
    CM_ASSERT(size);

    p_dev->p_start = (uint8_t*)p_buf;
    p_dev->size    = size;
    p_dev->has     = 0;

    return 0;
}

void* cm_buf_cur(cm_buf_t* p_dev)
{
    CM_ASSERT(p_dev);
    return &p_dev->p_start[p_dev->has];
}

uint8_t cm_buf_full(cm_buf_t* p_dev)
{
    CM_ASSERT(p_dev);
    return p_dev->has >= p_dev->size;
}

uint32_t cm_buf_remain(cm_buf_t* p_dev)
{
    CM_ASSERT(p_dev);
    return p_dev->size - p_dev->has;
}

int cm_buf_add_used(cm_buf_t* p_dev, uint32_t size)
{
    if (p_dev->has + size > p_dev->size) {
        return -1;
    }

    p_dev->has += size;

    return 0;
}

void* cm_buf_malloc_align(cm_buf_t* p_dev, uint32_t size, uint8_t align)
{
    CM_ASSERT(p_dev);

    uint8_t* p_tmp =
        (uint8_t*)CM_ALIGN_UP((size_t)(&p_dev->p_start[p_dev->has]), align);
    if ((uint32_t)(p_tmp - p_dev->p_start) > p_dev->size) {
        return CM_NULL;
    }

    if (p_tmp + size > p_dev->p_start + p_dev->size) {
        return CM_NULL;
    }

    p_dev->has = p_tmp - p_dev->p_start + size;

    return p_tmp;
}

void* cm_buf_malloc(cm_buf_t* p_dev, uint32_t size)
{
    CM_ASSERT(p_dev);

    if (p_dev->has + size > p_dev->size) {
        return CM_NULL;
    }

    void* p_buf  = &p_dev->p_start[p_dev->has];
    p_dev->has  += size;

    return p_buf;
}

//end file
