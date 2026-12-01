/**
 * \file cm_attr.h
 *
 * \brief Attribute interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-11-29 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_ATTR_H_
#define __CM_ATTR_H_

#include "stdint.h"
#include "cm_malloc.h"

/** \brief Hash string define */
typedef struct cm_attr {
    char*    val;
    uint32_t val_len;
} cm_attr_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
* \brief New attribute with value format
* \param[in] fmt : Value format
* \return !NULL, Pointer to the attribute
*/
cm_attr_t* cm_attr_new(const char* fmt, ...);

/**
* \brief Add attribute to database with key format
* \param[in] fmt : Key format
* \return 0 on success; otherwise the supplied attribute is freed.
* \note After successful context initialization, ownership transfers to this
*       function on both success and failure. Do not reuse a transferred pointer.
*/

int cm_attr_add(cm_attr_t* p_attr, const char* fmt, ...);

#define CM_ATTR_SET_BASE(key, value) cm_attr_add(cm_attr_new(value), key)
#define CM_ATTR_SET_KEY_FMT(key_fmt, value, ...) \
    cm_attr_add(cm_attr_new(value), key_fmt, ##__VA_ARGS__)
#define CM_ATTR_SET_VAL_FMT(key, val_fmt, ...) \
    cm_attr_add(cm_attr_new(val_fmt, ##__VA_ARGS__), key)

/**
* \brief Remove attribute by key format
* \param[in] fmt : Key format
* \return 0 for remove ok
*/
int cm_attr_remove(const char* fmt, ...);

/**
* \brief Read attribute by key format
* \param[in] buf  : Buffer to store the attribute value
* \param[in] size : Buffer size
* \param[in] fmt  : Key format
* \return Value length on success; -1 for absent key or insufficient capacity.
* \note Copies exactly val_len bytes, without adding NUL. NULL/zero storage is
*       permitted for an empty value; this is not a required-length query.
*/
int cm_attr_read(char* buf, uint32_t size, const char* fmt, ...);

/**
* \brief Visit attributes while holding the context mutex.
* \note The callback must not call attribute APIs or modify the database.
*       Key/value pointers are borrowed and must not be retained.
* \param[in] pfn   : Callback function
* \param[in] p_arg : Callback argument
* \return None
*/
void cm_attr_foreach(void (*pfn)(const char* key, const char* val, void* p_arg),
                     void* p_arg);

/**
* \brief Initialize the process-lifetime attribute context.
* \note Call from a single initialization thread. Successful repeated calls are
*       no-ops, preserve attributes, and do not change allocator or capacities.
*       Failure leaves the context unpublished and allows a later retry.
* \param[in] bucket   : Bucket count
* \param[in] key_max  : Key max length
* \param[in] p_malloc : Malloc function
* \return 0 for ok
*/
int cm_attr_ctx_init(uint32_t bucket, uint32_t key_max, cm_malloc_t* p_malloc);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_ATTR_H_
