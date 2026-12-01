/**
 * \file cm_sfdog.h
 *
 * \brief Soft dog interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_SFDOG_H_
#define __CM_SFDOG_H_

#include "cm_obj.h"

/** \brief Soft dog define */
typedef struct cm_sfdog {
    cm_obj_t    obj;
    cm_list_t   node;
    const char* name;
    uint32_t    tick;
} cm_sfdog_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Soft watch dog thread entry
 * \param[in] p_arg : Not used keep NULL
 * \return None
 */
void cm_sfdog_thread_entry(void* p_arg);

/**
 * \brief Register a client
 * \param[in] p_client : Pointer to client
 * \param[in] name     : Client name
 * \return None
 */
void cm_sfdog_client_register(cm_sfdog_t* p_dog, const char* name);

/**
 * \brief Client join to watch job
 * \param[in] p_client : Pointer to client
 * \param[in] time_out : Time out for unit millisecond
 * \return None
 */
void cm_sfdog_srv_join(cm_sfdog_t* p_dog, uint32_t time_out);

/**
 * \brief Exit the client
 * \param[in] p_client : Pointer to client
 * \return None
 */
void cm_sfdog_srv_exit(cm_sfdog_t* p_dog);

/**
 * \brief Continue a client
 * \param[in] p_client : Pointer to client
 * \param[in] time_out : Time out for unit millisecond
 * \return None
 */
void cm_sfdog_srv_continue(cm_sfdog_t* p_dog, uint32_t time_out);

/**
 * \brief For each all the client
 * \param[in] pfn_foreach : Callback to handle every client
 * \return None
 */
void cm_sfdog_foreach(void (*pfn_foreach)(cm_sfdog_t* p_dog));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_SFDOG_H_
