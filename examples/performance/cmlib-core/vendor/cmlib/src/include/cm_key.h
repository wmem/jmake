/**
 * \file cm_key.h
 *
 * \brief Key interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_KEY_H_
#define __CM_KEY_H_

#include "cm_obj.h"

/** \brief Key level read */
typedef uint8_t (*cm_key_in_cb_t)(void* p_arg);

/** \brief Key Memory */
typedef struct cm_key {
    cm_obj_t       obj;
    cm_list_t      node;
    cm_list_t      event;
    const char*    name;
    cm_key_in_cb_t pfn_key_in;
    void*          p_arg;
    uint8_t        init;

    uint8_t  last_level;
    uint32_t last_time;
    uint32_t next_time;
    uint32_t press_time;

    uint32_t period;
    uint8_t  read_flag;
    uint8_t  state;
    uint16_t shake_delay;
} cm_key_t;

/** \brief Key Event info */
typedef struct cm_key_ev_info {
    uint8_t num;
} cm_key_ev_info_t;

/** \brief Key Event memory */
typedef struct cm_key_ev {
    cm_list_t               node;
    void*                   p_arg;
    const cm_key_ev_info_t* p_info;
} cm_key_ev_t;

/** \brief Wait forever */
#define CM_KEY_WAIT_FOREVER (0xFFFFFFFF)

/** \brief Key center define */
typedef struct cm_key_center {
    void      (*pfn_time_out)(void* p_arg);
    void*     p_timeout_arg;
    uint32_t  time_out;
    void*     p_sem;
    void*     p_lock;
    cm_key_t* p_key;
    uint32_t  last_change_time;
} cm_key_center_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the Key center
 * \param[in] stack_size : Thread stack size
 * \param[in] priority   : Thread Priority
 * \return 0 Initialize OK
 */
int cm_key_center_init(uint16_t stack_size, int priority);

/**
 * \brief Configure the key center callback When idle time out
 * \param[in] pfn_time_out : Callback then center idle time out
 * \param[in] p_arg        : Callback argument
 * \param[in] time_out     : Idle time out for unit millisecond
 * \return None
 */
void cm_key_center_idle_config(void     (*pfn_time_out)(void* p_arg),
                               void*    p_arg,
                               uint32_t time_out);

/**
 * \brief Register a key device
 * \param[in] p_key       : Pointer to key memory
 * \param[in] name        : Key name
 * \param[in] pfn_in      : Callback to read level
 * \param[in] shake_delay : Shake delay, must > 0
 * \return 0 Initialize OK
 */
int cm_key_register(cm_key_t*      p_key,
                    const char*    name,
                    cm_key_in_cb_t pfn_in,
                    void*          p_arg,
                    uint16_t       shake_delay);

/**
 * \brief Key level changed
 * \param[in] p_key       : Pointer to key memory
 * \return None
 */
void cm_key_event(cm_key_t* p_key);

/**
 * \brief Find Key by name
 * \param[in] name : Key name
 * \return Pointer to key memory
 */
cm_key_t* cm_key_find(const char* name);

/**
 * \brief Key level changed
 * \param[in] p_key : Pointer to key memory
 * \return 0 : Key pressed
 * \return 1 : Key released
 */
uint8_t cm_key_level(cm_key_t* p_key);

/**
 * \brief Start Key period scan
 * \param[in] key : Key name
 * \return 0 Start OK
 */
int cm_key_start_period(const char* key, uint32_t millisecond);

/**
 * \brief Stop Key period scan
 * \param[in] key : Key name
 * \return 0 Stop OK
 */
int cm_key_stop_period(const char* key);

/**
 * \brief Subscribe key event
 * \param[in] key    : Key name
 * \param[in] p_ev   : Pointer to the event memory
 * \param[in] p_info : Pointer to the event info
 * \param[in] p_arg  : Argument when receive event
 * \return Subscribe OK
 */
int cm_key_subscribe(const char*             key,
                     cm_key_ev_t*            p_ev,
                     const cm_key_ev_info_t* p_info,
                     void*                   p_arg);

/**
 * \brief UNSubscribe key event
 * \param[in] key    : Key name
 * \param[in] p_ev   : Pointer to the event memory
 * \return UNSubscribe OK
 */
int cm_key_unsubscribe(const char* key, cm_key_ev_t* p_ev);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_KEY_H_
