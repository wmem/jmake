/**
 * \file cm_flash_map.h
 *
 * \brief FLash map interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_FLASH_MAP_H_
#define __CM_FLASH_MAP_H_

#include "cm_def.h"

/** \brief Map define */
typedef struct cm_flash_map {
    size_t data_addr;
    size_t data_size;
    size_t start;
    size_t end;
} cm_flash_map_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize flash map
 * \param[in] p_map : Pointer to the map interface
 * \param[in] flash : Flash part
 * \return 0 Initialize OK
 * \note Requires a CPU-readable CM_FLASH_FLAG_MAP partition. Validates CRC,
 *       bounded NUL-terminated records, and zero padding before publishing.
 *       data_addr/data_size cover the complete serialized image, including header.
 *       Returned mapped strings stay valid only while that image is unchanged.
 */
int cm_flash_map_init(cm_flash_map_t* p_map, const char* flash);

/**
 * \brief Get map value
 * \param[in] p_map : Pointer to the map interface
 * \param[in] key   : Map key
 * \return !NULL key value
 */
const char* cm_flash_map_value(cm_flash_map_t* p_map, const char* key);

/** \brief Flash map pair */
typedef struct cm_flash_map_pair {
    const char* key;
    const char* value;
} cm_flash_map_pair_t;

/**
 * \brief Save the flash map info
 * \param[in] flash  : Flash part name
 * \param[in] p_pair : Map pair info
 * \param[in] count  : Map info count
 * \return 0 on success; -1 for invalid input or storage failure.
 * \note Format: native-endian uint32_t magic(0x464d4150), CRC32, payload size,
 *       followed by key=value\0 records zero-padded individually to four bytes.
 *       Keys must not contain '='; values may contain '=' and may be empty.
 *       Input strings must remain stable and not overlap the target partition.
 *       Input validation precedes writes; backend failure may destroy the old
 *       image. The valid header is committed last, not a dual-copy atomic update.
 */
int cm_flash_map_save(const char*                flash,
                      const cm_flash_map_pair_t* p_pair,
                      uint16_t                   count);

/**
 * \brief Save a complete serialized flash-map image, including its header.
 * \param[in] flash  : Flash part name
 * \param[in] p_data : Stable input buffer, not overlapping the target partition
 * \param[in] size   : Complete image size in bytes (uint16_t API limit)
 * \return 0 on success; -1 for invalid length/magic/CRC/records or I/O failure.
 * \note For example, pass a RAM copy of map.data_addr/map.data_size. A raw
 *       payload without its 12-byte header is not accepted. Same commit and
 *       backend erase/program requirements as cm_flash_map_save().
 */
int cm_flash_map_save_data(const char* flash,
                           const void* p_data,
                           uint16_t    size);

/**
 * \brief Print the map info
 * \param[in] flash     : Flash part name
 * \param[in] pfn_print : Print callback
 * \return None
 */
void cm_flash_map_print(const char* flash,
                        int         (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_FLASH_MAP_H_
