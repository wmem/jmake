/**
 * \file cm_bitops.h
 *
 * \brief Bit option define
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_BITOPS_H
#define __CM_BITOPS_H

#include "stdint.h"

/** \brief Bit set */
#define CM_BIT(bit) (1UL << (bit))

/** \brief Value move bit */
#define CM_SBF(value, field) ((value) << (field))

/** \brief Value set bit number */
#define CM_BIT_SET(data, bit) ((data) |= CM_BIT(bit))

/** \brief Value clear bit number */
#define CM_BIT_CLR(data, bit) ((data) &= ~CM_BIT(bit))

/** \brief Value set mask */
#define CM_BIT_SET_MASK(data, mask) ((data) |= (mask))

/** \brief Value clear mask */
#define CM_BIT_CLR_MASK(data, mask) ((data) &= ~(mask))

/** \brief Toggle the data bit number */
#define CM_BIT_TOGGLE(data, bit) ((data) ^= CM_BIT(bit))

/** \brief Modify the data bit number */
#define CM_BIT_MODIFY(data, bit, value) \
    ((value) ? CM_BIT_SET(data, bit) : CM_BIT_CLR(data, bit))

/** \brief Test the value number bit is set */
#define CM_BIT_ISSET(data, bit) ((data) & CM_BIT(bit))

/** \brief Get the value number bit */
#define CM_BIT_GET(data, bit) (CM_BIT_ISSET(data, bit) ? 1 : 0)

/** \brief Get bits mask */
#define CM_BITS_MASK(n) (~((~0UL) << (n)))

/** \brief Get the data bits value for start to start+length */
#define CM_BITS_GET(data, start, len) (((data) >> (start)) & CM_BITS_MASK(len))

/** \brief Set the data bits value for start to start+length */
#define CM_BITS_SET(data, start, len, value) \
    ((data) = (((data) & ~CM_SBF(CM_BITS_MASK(len), (start))) | \
               CM_SBF((value) & (CM_BITS_MASK(len)), (start))))

/** \brief Get bitmap size from bit count */
#define cm_bitmap_size(count) \
    ((count & 0x07) == 0 ? count >> 3 : (count >> 3) + 1)

/** \brief Set bitmap num bit */
#define cm_bitmap_set(p_bitmap, num) CM_BIT_SET(p_bitmap[num >> 3], num & 0x07)

/** \brief Clear num bit */
#define cm_bitmap_clr(p_bitmap, num) CM_BIT_CLR(p_bitmap[num >> 3], num & 0x07)

/** \brief Bitmap bit has be set */
#define cm_bitmap_contain(p_bitmap, num) \
    CM_BIT_ISSET(p_bitmap[num >> 3], num & 0x07)

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Get the MIN data number can be set in bitmap
 * \param[in] p_bitmap : Pointer to bitmap memory
 * \param[in] max      : Bitmap max data number
 * \return -1 No data number can used
 * \return >= 0 MIN number
 */
int cm_bitmap_unused_min(uint8_t* p_bitmap, uint32_t max);

/**
 * \brief Get the used data number MIN
 * \param[in] p_bitmap : Pointer to bitmap memory
 * \param[in] max      : Bitmap max data number
 * \return -1 No data number used
 * \return >= 0 MIN number used
 */
int cm_bitmap_used_min(uint8_t* p_bitmap, uint32_t max);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_BITOPS_H
