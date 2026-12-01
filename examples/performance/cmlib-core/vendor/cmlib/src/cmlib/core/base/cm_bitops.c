/**
 * \file cm_bitops.c
 *
 * \brief Bit operation.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#include "cm_bitops.h"

int cm_bitmap_unused_min(uint8_t* p_bitmap, uint32_t max)
{
    int      ret  = -1;
    uint32_t size = (max >> 3) + 1;

    for (uint32_t i = 0; i < size; i++) {
        for (uint8_t j = 0; j < 8; j++) {
            ret = (i << 3) + j;
            if (ret >= (int)max) {
                return -1;
            }
            if ((p_bitmap[i] & CM_BIT(j)) == 0) {
                return ret;
            }
        }
    }

    return ret;
}

int cm_bitmap_used_min(uint8_t* p_bitmap, uint32_t max)
{
    int      ret  = -1;
    uint32_t size = (max >> 3) + 1;

    for (uint32_t i = 0; i < size; i++) {
        for (uint8_t j = 0; j < 8; j++) {
            ret = (i << 3) + j;
            if (ret >= (int)max) {
                return -1;
            }
            if ((p_bitmap[i] & CM_BIT(j)) != 0) {
                return ret;
            }
        }
    }

    return ret;
}

//end file
