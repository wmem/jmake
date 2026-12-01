/**
 * \file cm_service.h
 *
 * \brief Service interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_SERVICE_H_
#define __CM_SERVICE_H_

#include "cm_def.h"

/** \brief Callback for service */
typedef int (*cm_srv_cb_t)(uint16_t num,
                           void*    p_arg,
                           uint8_t* p_buf,
                           size_t   size);
#define CM_SRV_CALLBACK(callback) \
    static int callback(uint16_t num, void* p_arg, uint8_t* p_buf, size_t size)

/** \brief Service element */
typedef struct cm_srv_elm {
    void*       p_arg;
    cm_srv_cb_t pfn_srv;
} cm_srv_elm_t;

/** \brief Service configure info */
typedef struct cm_srv_info {
    cm_srv_elm_t* elm_array;
    uint32_t      elm_num;
} cm_srv_info_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the Service
 * \param[in] p_info : Pointer to the service configure info
 * \return 0 Initialize OK
 */
int cm_srv_init(const cm_srv_info_t* p_info);

/**
 * \brief Register service
 * \param[in] num     : Service number
 * \param[in] pfn_srv : Callback for service
 * \param[in] p_arg   : Callback argument
 * \retval 0 Register OK
 * \retval !0 Register failed
 */
int cm_srv_register(uint16_t num, cm_srv_cb_t pfn_srv, void* p_arg);

/**
 * \brief Unregister service
 * \param[in] num     : Service number
 * \param[in] pfn_srv : Callback for service
 * \retval 0 Unregister OK
 * \retval !0 Unregister failed
 */
int cm_srv_unregister(uint16_t num, cm_srv_cb_t pfn_srv);

/**
 * \brief Apply a service
 * \param[in] num      : Service number
 * \param[in] p_buf    : Pointer to the data buffer
 * \param[in] size     : Buffer data size
 * \param[in] p_result : Apply result
 * \retval 0 Service is apply
 * \retval !0 No service can be apply
 */
int cm_srv_apply(uint16_t num, void* p_buf, size_t size, int* p_result);
#define CM_SRV_APPLY_NUM(num) cm_srv_apply(num, CM_NULL, 0, CM_NULL)

/** \brief Get the service apply */
#define CM_SRV_GET_REQ(type) \
    (type*)p_buf; \
    CM_ASSERT(sizeof(type) == size)

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_SERVICE_H_
