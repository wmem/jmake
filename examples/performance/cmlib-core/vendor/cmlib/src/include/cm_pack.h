/**
 * \file cm_pack.h
 *
 * \brief Link packet.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_PACK_H_
#define __CM_PACK_H_

#include "stdint.h"

/** \brief packet define */
typedef struct cm_pack {
    uint8_t*        p_data;
    uint16_t        size;
    struct cm_pack* p_next;
} cm_pack_t;

/** \brief Foreach packet */
#define CM_PACK_FOREACH(p_each, p_first) \
    for ((p_each) = (p_first); (p_each); (p_each) = (p_each)->p_next)

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the packet
 * \param[in] p_pack : Pointer to packet memory
 * \param[in] p_data : Packet data
 * \param[in] size   : Data size
 * \return None
 */
void cm_pack_init(cm_pack_t* p_pack, void* p_data, uint16_t size);

/**
 * \brief Add a packet to packet list
 * \param[in] p_first : Pointer to first packet memory
 * \param[in] p_add   : Pointer to add packet memory
 * \return None
 */
void cm_pack_add(cm_pack_t* p_first, cm_pack_t* p_add);

/**
 * \brief Get all the packet length
 * \param[in] p_first : Pointer to first packet memory
 * \return All packet length
 */
uint32_t cm_pack_len(cm_pack_t* p_first);

/**
 * \brief Copy all packet to buffer
 * \param[in] p_first : Pointer to first packet memory
 * \param[in] p_buf   : Buffer to save the packet
 * \param[in] size    : Buffer length
 * \return Actual bytes copied, bounded by size and total packet length.
 */
int cm_pack_cpy(cm_pack_t* p_first, void* p_buf, uint32_t size);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_PACK_H_
