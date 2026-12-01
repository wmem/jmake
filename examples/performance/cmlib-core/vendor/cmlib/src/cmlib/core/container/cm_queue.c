/**
 * \file cm_queue.c
 *
 * \brief Queue interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "string.h"
#include "cm_def.h"
#include "cm_queue.h"

int cm_queue_push_head(cm_queue_t* p_que, const void* p_elm)
{
    CM_ASSERT(p_que);

    if (cm_queue_full(p_que)) {
        return -1;
    }

    p_que->front = p_que->front == 0 ? p_que->num_max - 1 : p_que->front - 1;
    memcpy(p_que->p_buf + p_que->front * p_que->elm_size,
           p_elm,
           p_que->elm_size);
    p_que->num += 1;

    return 0;
}

int cm_queue_push(cm_queue_t* p_que, const void* p_elm)
{
    CM_ASSERT(p_que);

    if (cm_queue_full(p_que)) {
        return -1;
    }

    memcpy(p_que->p_buf + p_que->rear * p_que->elm_size,
           p_elm,
           p_que->elm_size);

    p_que->rear  = (p_que->rear + 1) % p_que->num_max;
    p_que->num  += 1;

    return 0;
}

int cm_queue_push_force(cm_queue_t* p_que, const void* p_elm)
{
    CM_ASSERT(p_que);
    CM_ASSERT(p_elm);

    if (cm_queue_push(p_que, p_elm) == 0) {
        return 0;
    }

    p_que->front = (p_que->front + 1) % p_que->num_max;
    memcpy(p_que->p_buf + p_que->rear * p_que->elm_size,
           p_elm,
           p_que->elm_size);
    p_que->rear = (p_que->rear + 1) % p_que->num_max;

    return 0;
}

int cm_queue_pop(cm_queue_t* p_que, void* p_buf)
{
    CM_ASSERT(p_que);

    if (p_que->num == 0) {
        return -1;
    }

    if (p_buf) {
        memcpy(p_buf,
               p_que->p_buf + p_que->front * p_que->elm_size,
               p_que->elm_size);
    }

    p_que->front  = (p_que->front + 1) % p_que->num_max;
    p_que->num   -= 1;

    return 0;
}

int cm_queue_get(cm_queue_t* p_que, uint16_t num, void* p_buf)
{
    uint16_t pos;

    CM_ASSERT(p_que);
    CM_ASSERT(p_buf);

    if (num >= p_que->num) {
        return -1;
    }

    pos = (p_que->front + num) % p_que->num_max;

    if (p_buf) {
        memcpy(p_buf, p_que->p_buf + pos * p_que->elm_size, p_que->elm_size);
    }

    return 0;
}

void* cm_queue_pos(cm_queue_t* p_que, uint16_t num)
{
    uint16_t pos;

    CM_ASSERT(p_que);

    if (num >= p_que->num) {
        return CM_NULL;
    }

    pos = (p_que->front + num) % p_que->num_max;

    return p_que->p_buf + pos * p_que->elm_size;
}

int cm_queue_clr(cm_queue_t* p_que)
{
    CM_ASSERT(p_que);
    p_que->front = 0;
    p_que->rear  = 0;
    p_que->num   = 0;

    return 0;
}

int cm_queue_exist(cm_queue_t* p_que, void* p_elm)
{
    CM_ASSERT(p_que);
    CM_ASSERT(p_elm);

    uint16_t i = 0;
    uint16_t pos;

    for (i = 0; i < p_que->num; i++) {
        pos = (p_que->front + i) % p_que->num_max;
        if (memcmp(p_que->p_buf + pos * p_que->elm_size,
                   p_elm,
                   p_que->elm_size) == 0) {
            return 1;
        }
    }

    return 0;
}

int cm_queue_count(cm_queue_t* p_que)
{
    CM_ASSERT(p_que);

    return p_que->num;
}

int cm_queue_empty(cm_queue_t* p_que)
{
    CM_ASSERT(p_que);

    return (p_que->num == 0);
}

int cm_queue_full(cm_queue_t* p_que)
{
    CM_ASSERT(p_que);

    return (p_que->num == p_que->num_max);
}

int cm_queue_init(cm_queue_t* p_que,
                  void*       p_buf,
                  uint16_t    elm_size,
                  uint16_t    num_max)
{
    CM_ASSERT(p_que);
    CM_ASSERT(p_buf);
    CM_ASSERT(elm_size);
    CM_ASSERT(num_max);

    p_que->front    = 0;
    p_que->rear     = 0;
    p_que->num      = 0;
    p_que->num_max  = num_max;
    p_que->elm_size = elm_size;
    p_que->p_buf    = p_buf;

    return 0;
}

//end file
