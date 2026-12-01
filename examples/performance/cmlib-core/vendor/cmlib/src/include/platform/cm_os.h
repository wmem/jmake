/**
 * \file cm_os.h
 *
 * \brief OS interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_OS_H_
#define __CM_OS_H_

#include "stdint.h"
#include "cm_list.h"

#ifdef CMOS_INCLUDE
#include CMOS_INCLUDE
#endif

/** \brief Wait forever */
#define CMOS_WAIT_FOREVER 0xFFFFFFFFUL

/** \brief OS status */
typedef enum cmos_status {
    CMOS_OK = 0, /** \brief Operation completed successfully. */
    CMOS_ERROR =
        -1, /** \brief Unspecified RTOS error: run-time error but no other error message fits. */
    CMOS_ERROR_TMOUT =
        -2, /** \brief Operation not completed within the timeout period. */
    CMOS_ERROR_RESOURSE  = -3, /** \brief Resource not available. */
    CMOS_ERROR_PARAMETER = -4, /** \brief Parameter error. */
    CMOS_ERROR_NOMEMORY =
        -5, /** \brief System is out of memory: it was impossible to allocate or reserve memory for the operation. */
    CMOS_ERROR_ISR =
        -6, /** \brief Not allowed in ISR context: the function cannot be called from interrupt service routines. */
    CMOS_ERROR_NOT_SUPPORT = -7, /** \brief Not support. */
} cmos_status_t;

/** \brief OS priority define. Smaller value means higher logical priority. */
#ifndef CMOS_PRO_HIGHEST
#define CMOS_PRO_HIGHEST 0
#endif
#ifndef CMOS_PRO_HIGH
#define CMOS_PRO_HIGH 1
#endif
#ifndef CMOS_PRO_NORMAL_HIGH
#define CMOS_PRO_NORMAL_HIGH 2
#endif
#ifndef CMOS_PRO_NORMAL
#define CMOS_PRO_NORMAL 3
#endif
#ifndef CMOS_PRO_NORMAL_LOW
#define CMOS_PRO_NORMAL_LOW 4
#endif
#ifndef CMOS_PRO_LOW
#define CMOS_PRO_LOW 5
#endif
#ifndef CMOS_PRO_LOWEST
#define CMOS_PRO_LOWEST 6
#endif

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

//------------------------------------------------------------------------------
// Thread
//------------------------------------------------------------------------------

/** \brief Thread define */
typedef void* cmos_thread_t;

/** \brief Thread entry */
typedef void (*cmos_thread_entry_t)(void* p_arg);

/**
 * \brief Create thread
 * \param[in] name       : The name of thread
 * \param[in] stack_size : Thread stack size in bytes. 0 lets the backend use its default.
 * \param[in] priority   : Logical priority in [CMOS_PRO_HIGHEST, CMOS_PRO_LOWEST].
 *                         Smaller value means higher priority.
 * \param[in] pfn_entry  : Thread entry
 * \param[in] p_arg      : Thread entry arg
 * \return Pointer to thread, if NULL, create thread failed
 */
cmos_thread_t cmos_thread_create(const char*         name,
                                 uint32_t            stack_size,
                                 int                 priority,
                                 cmos_thread_entry_t pfn_entry,
                                 void*               p_arg);

/**
 * \brief Get thread pointer
 * \return Pointer to thread
 */
cmos_thread_t cmos_thread_self(void);

/**
 * \brief Yield execution to another ready thread of suitable priority.
 * \return None
 */
void cmos_thread_yield(void);

/**
 * \brief System delay
 * \param[in] ms : Time for unit millisecond
 * \return None
 */
void cmos_mdelay(uint32_t ms);

/**
 * \brief Get the current time
 * \return System time for unit millisecond
 */
uint32_t cmos_ms_get(void);

//------------------------------------------------------------------------------
// Semaphore
//------------------------------------------------------------------------------

/** \brief Semaphore define */
typedef void* cmos_sem_t;

/**
 * \brief Create the semaphore
 * \param[in] name : The name of semaphore
 * \param[in] init : Semaphore initialize value
 * \param[in] max  : Semaphore max value. A release at max returns CMOS_ERROR_RESOURSE.
 * \retval Pointer to semaphore, if NULL, create semaphore failed
 */
cmos_sem_t cmos_sem_create(const char* name, uint32_t init, uint32_t max);

/**
 * \brief Delete the semaphore
 * \param[in] p_sem : Pointer to semaphore
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_sem_delete(cmos_sem_t p_sem);

/**
 * \brief Take Semaphore for time out
 * \param[in] p_sem  : Pointer to semaphore
 * \param[in] time_ms: Time out for unit millisecond(0:no wait, CMOS_WAIT_FOREVER:wait forever)
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_sem_take(cmos_sem_t p_sem, uint32_t time_ms);

/**
 * \brief Release the Semaphore
 * \param[in] p_sem : Pointer to semaphore
 * \note RTOS backends may support this operation from ISR context. Blocking
 *       semaphore operations are thread-context only.
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_sem_release(cmos_sem_t p_sem);

//------------------------------------------------------------------------------
// Mutex
//------------------------------------------------------------------------------

/** \brief Mutex define */
typedef void* cmos_mutex_t;

/**
 * \brief Create the mutex
 * \param[in] name : The name of mutex
 * \retval Pointer to mutex, if NULL, create mutex failed
 */
cmos_mutex_t cmos_mutex_create(const char* name);

/**
 * \brief delete the mutex
 * \param[in] p_mutex : Pointer to mutex
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_mutex_delete(cmos_mutex_t p_mutex);

/**
 * \brief Take the Mutex
 * \param[in] p_mutex : Pointer to mutex
 * \param[in] time_ms : Time out for unit millisecond(0:no wait, CMOS_WAIT_FOREVER:wait forever)
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_mutex_take(cmos_mutex_t p_mutex, uint32_t time_ms);

/**
 * \brief Release the mutex
 * \param[in] p_mutex : Pointer to mutex
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_mutex_release(cmos_mutex_t p_mutex);

//------------------------------------------------------------------------------
// Event
//------------------------------------------------------------------------------
#ifndef CMOS_EVENT_IMPL_EXTERN

/** \brief Event define */
typedef struct cmos_event {
    cmos_sem_t p_sem;
    uint32_t   wait;
    uint32_t   current;
} cmos_event_t;

#endif // CMOS_EVENT_IMPL_EXTERN

/**
 * \brief Event init
 * \param[in] p_event : Pointer to event
 * \param[in] name    : The name of event
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_event_init(cmos_event_t* p_event, const char* name);

/**
 * \brief Event deinit
 * \param[in] p_event : Pointer to event
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_event_deinit(cmos_event_t* p_event);

/**
 * \brief Wait the event
 * \param[in] p_event    : Pointer to event
 * \param[in] event_wait : Event to wait, when one event happen or time out, return
 * \param[in] time_ms    : Time out for unit millisecond(0:no wait, CMOS_WAIT_FOREVER:wait forever)
 * \param[out] p_recv    : On success, all accumulated event bits (all consumed).
 *                        On timeout, the caller's value is unchanged.
 * \note The built-in implementation supports one waiter per event object at a
 *       time, wakes for any requested bit, and consumes all accumulated bits,
 *       not just the matching subset. External backends must explicitly
 *       document any different event semantics.
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_event_wait(cmos_event_t* p_event,
                              uint32_t      event_wait,
                              uint32_t      time_ms,
                              uint32_t*     p_recv);

/**
 * \brief Send event
 * \param[in] p_event    : Pointer to event
 * \param[in] event_send : Event to send
 * \retval @see cmos_status_t for more return value
 */
cmos_status_t cmos_event_send(cmos_event_t* p_event, uint32_t event_send);

//------------------------------------------------------------------------------
// Timer
//------------------------------------------------------------------------------
/** \brief Timer callback */
typedef void (*cmos_timer_cb_t)(void* p_arg);

#ifndef CMOS_TIMER_IMPL_EXTERN
/** \brief Timer define */
typedef struct cmos_timer {
    cm_list_t       node;
    const char*     name;
    uint32_t        period_ms;
    uint32_t        time_ms;
    cmos_timer_cb_t pfn_cb;
    void*           p_arg;
} cmos_timer_t;
#endif // CMOS_TIMER_IMPL_EXTERN

/**
 * \brief Timer init
 * \param[in] p_timer : Pointer to timer
 * \param[in] period  : Timer is period
 * \param[in] name    : The name of timer
 * \param[in] pfn_cb  : Timer time out callback
 * \param[in] p_arg   : Callback arg
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_timer_init(cmos_timer_t*   p_timer,
                              const char*     name,
                              uint8_t         period,
                              cmos_timer_cb_t pfn_cb,
                              void*           p_arg);

/**
 * \brief Timer deinit
 * \param[in] p_timer : Pointer to timer
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_timer_deinit(cmos_timer_t* p_timer);

/**
 * \brief Start or restart a timer; deadline equality counts as due.
 * \note The built-in worker queues the next periodic occurrence before invoking
 *       its callback, so callback stop/restart/deinit takes precedence. A zero
 *       delay is allowed only for one-shot timers. Stop/deinit is not a join:
 *       callers must synchronize object lifetime against concurrent callbacks.
 * \param[in] p_timer : Pointer to timer
 * \param[in] tm_ms   : Time out for unit millisecond(<0xFFFFFFFF/2)
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_timer_start(cmos_timer_t* p_timer, uint32_t tm_ms);

/**
 * \brief Timer stop
 * \param[in] p_timer : Pointer to timer
 * \return @see cmos_status_t for more return value
 */
cmos_status_t cmos_timer_stop(cmos_timer_t* p_timer);

/**
 * \brief Initialize the timer thread
 * \param[in] pro        : Timer thread pro
 * \param[in] stack_size : Timer thread stack size
 * \return 0 Initialize OK
 */
int cmos_timer_thread_init(int pro, uint32_t stack_size);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_OS_H_
