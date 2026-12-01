/**
 * \file cm_event.h
 *
 * \brief Event interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_EVENT_H_
#define __CM_EVENT_H_

#include "cm_list.h"

/** \brief Callback for event subscribe */
typedef void (*cm_event_cb_t)(uint16_t    num,
                              const void* p_buf,
                              uint16_t    size,
                              void*       p_arg);
#define CM_EVENT_CALLBACK(callback) \
    static void callback(uint16_t    num, \
                         const void* p_buf, \
                         uint16_t    size, \
                         void*       p_arg)

/** \brief Description of subscribe */
typedef struct cm_event_sub_desc {
    cm_list_t     node;
    uint16_t      num;
    void*         p_arg;
    cm_event_cb_t pfn_ev;
} cm_event_sub_desc_t;

/** \brief Global event center */
typedef struct cm_event_center_info {
    cm_list_t* p_head_list;
    uint16_t   ev_num_max;
} cm_event_center_info_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Event center initialize
 * \param[in] p_info : The pointer of Event center memory
 * \return 0 Initialize OK
 */
int cm_event_center_init(const cm_event_center_info_t* p_info);

/**
 * \brief Publish Event
 * \param[in] num   : Event number
 * \param[in] p_buf : Event data
 * \param[in] len   : Event data size
 * \param[in] tmout : Publish time out for unit millisecond
 * \retval 0     : Publish OK
 * \retval Other : Publish Failed
 */
int cm_event_publish(uint16_t    num,
                     const void* p_buf,
                     uint16_t    len,
                     uint32_t    tmout);
#define CM_EVENT_PUBLISH_NUM(num) cm_event_publish(num, CM_NULL, 0, 1000)

/**
 * \brief Subscribe Event
 * \param[in] p_desc  : The pointer of subscribe description memory
 * \param[in] num     : Event number
 * \param[in] pfn_ev  : Callback of event
 * \param[in] p_arg   : Callback arg
 * \return 0 Subscribe OK
 */
int cm_event_subscribe(cm_event_sub_desc_t* p_desc,
                       uint16_t             num,
                       cm_event_cb_t        pfn_ev,
                       void*                p_arg);
#define CM_EVENT_SUB(num, pfn, arg) \
    { \
        static cm_event_sub_desc_t event; \
        cm_event_subscribe(&event, num, pfn, arg); \
    }

/**
 * \brief UNSubscribe Event
 * \param[in] p_desc  : The pointer of subscribe description memory
 * \return 0 UNSubscribe OK
 */
int cm_event_unsubscribe(cm_event_sub_desc_t* p_desc);

/**
 * \brief Configure the event lock
 * \param[in] p_mutex : The pointer of lock memory
 * \return none
 */
void cm_event_lock_config(void* p_mutex);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_EVENT_H_
