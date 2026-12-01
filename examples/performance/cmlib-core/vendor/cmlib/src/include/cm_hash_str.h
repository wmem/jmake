/**
 * \file cm_hash_str.h
 *
 * \brief Hash string interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-11-29 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_HASH_STR_H_
#define __CM_HASH_STR_H_

#include "stdarg.h"
#include "cm_hlist.h"
#include "cm_malloc.h"

/** \brief Hash string define */
typedef struct cm_hash_str {
    cm_malloc_t*     p_malloc;
    cm_hlist_head_t* p_bucket;
    char*            p_key;
    uint32_t         key_max;
    uint32_t         bucket;
} cm_hash_str_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Hash string foreach define */
typedef void (*cm_hash_str_foreach_t)(const char* key,
                                      void*       p_val,
                                      void*       p_arg);

/**
 * \brief New hash string ctx
 * \param[in] bucket   : Bucket count
 * \param[in] key_max  : Key max length
 * \param[in] p_malloc : Malloc function
 * \return Pointer to hash string
 */
cm_hash_str_t*
cm_hash_str_new(uint32_t bucket, uint32_t key_max, cm_malloc_t* p_malloc);

/**
 * \brief Foreach hash string
 * \param[in] p_hash       : Pointer to hash string
 * \param[in] pfn_foreach  : Foreach function
 * \param[in] p_arg        : Argument
 * \return None
 */
void cm_hash_str_foreach(cm_hash_str_t*        p_hash,
                         cm_hash_str_foreach_t pfn_foreach,
                         void*                 p_arg);

/**
 * \brief Clear hash string
 * \param[in] p_hash       : Pointer to hash string
 * \param[in] pfn_foreach  : Foreach function
 * \param[in] p_arg        : Argument
 * \return None
 */
void cm_hash_str_clear(cm_hash_str_t*        p_hash,
                       cm_hash_str_foreach_t pfn_foreach,
                       void*                 p_arg);

/**
 * \brief Free hash string
 * \param[in] p_hash       : Pointer to hash string
 * \param[in] pfn_foreach  : Foreach function
 * \param[in] p_arg        : Argument
 * \return None
 */
void cm_hash_str_free(cm_hash_str_t*        p_hash,
                      cm_hash_str_foreach_t pfn_foreach,
                      void*                 p_arg);

/**
 * \brief Set hash string
 * \param[in] p_hash : Pointer to hash string
 * \param[in] p_val  : Value
 * \param[in] p_old  : Old value
 * \param[in] fmt    : Format
 * \return None
 */
int cm_hash_str_set(cm_hash_str_t* p_hash,
                    void*          p_val,
                    void**         p_old,
                    const char*    fmt,
                    ...);
int cm_hash_str_set_arg(cm_hash_str_t* p_hash,
                        void*          p_val,
                        void**         p_old,
                        const char*    fmt,
                        va_list        args);

/**
 * \brief Get hash string
 * \param[in] p_hash : Pointer to hash string
 * \param[in] fmt    : Format
 * \return Pointer to value
 */
void* cm_hash_str_get(cm_hash_str_t* p_hash, const char* fmt, ...);
void* cm_hash_str_get_arg(cm_hash_str_t* p_hash, const char* fmt, va_list args);

/**
 * \brief Remove hash string
 * \param[in] p_hash : Pointer to hash string
 * \param[in] fmt    : Format
 * \return Pointer to value
 */
void* cm_hash_str_remove(cm_hash_str_t* p_hash, const char* fmt, ...);
void* cm_hash_str_remove_arg(cm_hash_str_t* p_hash,
                             const char*    fmt,
                             va_list        args);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_HASH_STR_H_
