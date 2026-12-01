/**
 * \file cm_pack.c
 *
 * \brief Link packet.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "string.h"
#include "cm_def.h"
#include "cm_pack.h"

void cm_pack_init(cm_pack_t* p_pack, void* p_data, uint16_t size)
{
    p_pack->p_data = p_data;
    p_pack->size   = size;
    p_pack->p_next = CM_NULL;
}

void cm_pack_add(cm_pack_t* p_first, cm_pack_t* p_add)
{
    while (p_first->p_next) {
        p_first = p_first->p_next;
    }
    p_first->p_next = p_add;
}

uint32_t cm_pack_len(cm_pack_t* p_first)
{
    uint32_t size = 0;
    while (p_first) {
        size    += p_first->size;
        p_first  = p_first->p_next;
    }
    return size;
}

int cm_pack_cpy(cm_pack_t* p_first, void* p_buf, uint32_t size)
{
    uint32_t cpy   = 0;
    uint8_t* p_cpy = p_buf;

    while (p_first) {
        if (cpy + p_first->size > size) {
            return -1;
        }
        memcpy(p_cpy + cpy, p_first->p_data, p_first->size);
        cpy     += p_first->size;
        p_first  = p_first->p_next;
    }
    return cpy;
}

//end file
