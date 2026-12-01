/**
 * \file cm_htimer.h
 *
 * \brief Hard timer interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_HTIMER_H_
#define __CM_HTIMER_H_

#include "cm_obj.h"

/** \brief Time out callback */
typedef void (*cm_htimer_cb_t)(void* p_arg);

/** \brief Driver for hard timer */
typedef struct cm_htimer_ops {
    void     (*pfn_start)(void* p_arg, uint32_t us);
    void     (*pfn_stop)(void* p_arg);
    uint32_t (*pfn_time)(void* p_arg);
} cm_htimer_ops_t;

/** \brief Timer define */
typedef struct cm_htimer {
    cm_obj_t               obj;       /**< \brief Node for object */
    uint8_t                state;     /**< \brief Current state */
    uint8_t                period;    /**< \brief Is period timer */
    cm_htimer_cb_t         pfn_cb;    /**< \brief Time out callback */
    void*                  p_cb_arg;  /**< \brief Callback arg */
    uint32_t               max_us;    /**< \brief Max time out */
    uint32_t               min_us;    /**< \brief Min time out */
    void*                  p_ops_arg; /**< \brief Driver arg */
    const cm_htimer_ops_t* p_ops;     /**< \brief Driver interface */
} cm_htimer_t;

/**
 * \brief Register a timer
 * \param[in] p_timer : Pointer to timer memory
 * \param[in] name    : Timer name
 * \param[in] max_us  : Max time out
 * \param[in] min_us  : Min time out
 * \param[in] p_ops   : Driver arg
 * \param[in] p_arg   : Driver interface
 * \return 0 : Register OK
 */
int cm_htimer_register(cm_htimer_t*           p_timer,
                       const char*            name,
                       uint32_t               max_us,
                       uint32_t               min_us,
                       const cm_htimer_ops_t* p_ops,
                       void*                  p_arg);

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Find a timer by name
 * \param[in] name : Timer name
 * \return !NULL Pointer to timer memory
 */
cm_htimer_t* cm_htimer_find(const char* name);

/**
 * \brief Initialize a timer
 * \param[in] p_timer : Pointer to timer memory
 * \param[in] pfn_cb  : Time out callback
 * \param[in] p_arg   : Callback arg
 * \return None
 * \note It can only initialize when the timer is not start.
 */
int cm_htimer_init(cm_htimer_t* p_timer, cm_htimer_cb_t pfn_cb, void* p_arg);

/**
 * \brief Start a timer
 * \param[in] p_timer : Pointer to timer memory
 * \param[in] us      : Time
 * \param[in] period  : Auto start when time out
 * \return 0 : Start timer OK
 * \note It can only start when the timer is initialize.
 * \note It can call any times, timer will restart when this function be called.
 */
int cm_htimer_start(cm_htimer_t* p_timer, uint32_t us, uint8_t peroid);

/**
 * \brief Stop a timer
 * \param[in] p_timer : Pointer to timer memory
 * \return 0 : Close OK
 */
int cm_htimer_stop(cm_htimer_t* p_timer);

/**
 * \brief Get timer time
 * \param[in] p_timer : Pointer to timer memory
 * \return Get the timer time microsecond
 */
uint32_t cm_htimer_time(cm_htimer_t* p_timer);

/**
 * \brief Timer interrupt handle
 * \param[in] p_timer : Pointer to timer memory
 * \return None
 */
void cm_htimer_irq(cm_htimer_t* p_timer);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_HTIMER_H_
