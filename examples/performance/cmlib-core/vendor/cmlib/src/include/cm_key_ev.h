/**
 * \file cm_key_ev.h
 *
 * \brief Key Event defile.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_KEY_EV_H_
#define __CM_KEY_EV_H_

#include "cm_key.h"

/** \brief Key Event define */
typedef enum cm_key_ev_num {
    CM_KEY_EV_UP = 0,      //Key up
    CM_KEY_EV_PRESS,       //Key press
    CM_KEY_EV_PRESS_LONG,  //Key press long
    CM_KEY_EV_CLICK,       //Key click
    CM_KEY_EV_MULTI_CLICK, //Key multiple click
} cm_key_ev_num_t;

// - Key up event -----------------------------------------------------------

/** \brief Key up callback */
typedef void (*cm_key_ev_up_t)(void* p_arg, uint8_t ev);

/** \brief Key up event info */
typedef struct cm_key_up_info {
    cm_key_ev_info_t parent;
    cm_key_ev_up_t   pfn_event;
} cm_key_up_info_t;

/** \brief Key up event memory */
typedef struct cm_key_up {
    cm_key_ev_t parent;
} cm_key_up_t;

/** \brief Subscribe the key up event */
#define CM_KEY_SUBSCRIBE_UP(keyname, pfn, p_arg) \
    { \
        static const cm_key_up_info_t __ev_info = { \
            {CM_KEY_EV_UP}, \
            pfn, \
        }; \
        static cm_key_up_t __ev; \
        int                ret = cm_key_subscribe(keyname, \
                                   (cm_key_ev_t*)&__ev, \
                                   (const cm_key_ev_info_t*)&__ev_info, \
                                   p_arg); \
        CM_ASSERT(ret == 0); \
    }

// - Key press event -----------------------------------------------------------

/** \brief Key up callback */
typedef void (*cm_key_ev_press_t)(void* p_arg, uint8_t ev);

/** \brief Key press event info */
typedef struct cm_key_press_info {
    cm_key_ev_info_t  parent;
    cm_key_ev_press_t pfn_event;
} cm_key_press_info_t;

/** \brief Key press event memory */
typedef struct cm_key_press {
    cm_key_ev_t parent;
} cm_key_press_t;

/** \brief Subscribe the key press event */
#define CM_KEY_SUBSCRIBE_PRESS(keyname, pfn, p_arg) \
    { \
        static const cm_key_press_info_t __ev_info = { \
            {CM_KEY_EV_PRESS}, \
            pfn, \
        }; \
        static cm_key_press_t __ev; \
        int                   ret = cm_key_subscribe(keyname, \
                                   (cm_key_ev_t*)&__ev, \
                                   (const cm_key_ev_info_t*)&__ev_info, \
                                   p_arg); \
        CM_ASSERT(ret == 0); \
    }

// - Key press long event ------------------------------------------------------

/** \brief Key press long callback */
typedef void (*cm_key_ev_press_long_t)(void* p_arg, uint8_t ev, uint32_t time);

/** \brief Key press long event info */
typedef struct cm_key_press_long_info {
    cm_key_ev_info_t       parent;
    uint16_t               period;
    cm_key_ev_press_long_t pfn_event;
} cm_key_press_long_info_t;

/** \brief Key press long event memory */
typedef struct cm_key_press_long {
    cm_key_ev_t parent;
    uint32_t    last_time;
} cm_key_press_long_t;

/** \brief Subscribe the key press long event */
#define CM_KEY_SUBSCRIBE_PRESS_LONG(keyname, pfn, p_arg, period) \
    { \
        static const cm_key_press_long_info_t __ev_info = { \
            {CM_KEY_EV_PRESS_LONG}, \
            period, \
            pfn, \
        }; \
        static cm_key_press_long_t __ev; \
        int                        ret = cm_key_subscribe(keyname, \
                                   (cm_key_ev_t*)&__ev, \
                                   (const cm_key_ev_info_t*)&__ev_info, \
                                   p_arg); \
        CM_ASSERT(ret == 0); \
    }

// - Key click event -----------------------------------------------------------

/** \brief Key click event */
typedef void (*cm_key_ev_click_t)(void* p_arg, uint8_t ev, uint32_t time);

/** \brief Key click event info */
typedef struct cm_key_click_info {
    cm_key_ev_info_t  parent;
    uint16_t          min_time;
    uint16_t          max_time;
    cm_key_ev_click_t pfn_event;
} cm_key_click_info_t;

/** \brief Key click event memory */
typedef struct cm_key_click {
    cm_key_ev_t parent;
} cm_key_click_t;

#define CM_KEY_SUBSCRIBE_CLICK(keyname, pfn, p_arg, min_time, max_time) \
    { \
        static const cm_key_click_info_t __ev_info = { \
            {CM_KEY_EV_CLICK}, \
            min_time, \
            max_time, \
            pfn, \
        }; \
        static cm_key_click_t __ev; \
        int                   ret = cm_key_subscribe(keyname, \
                                   (cm_key_ev_t*)&__ev, \
                                   (const cm_key_ev_info_t*)&__ev_info, \
                                   p_arg); \
        CM_ASSERT(ret == 0); \
    }

// - Key multiple click event ------------------------------------------

/** \brief Key click event */
typedef void (*cm_key_ev_multi_click_t)(void*   p_arg,
                                        uint8_t ev,
                                        uint8_t is_double);

/** \brief Key click event info */
typedef struct cm_key_multi_click_info {
    cm_key_ev_info_t        parent;
    uint16_t                min_time;
    uint16_t                max_time;
    uint16_t                max_interval;
    cm_key_ev_multi_click_t pfn_event;
} cm_key_multi_click_info_t;

/** \brief Key click event memory */
typedef struct cm_key_multi_click {
    cm_key_ev_t parent;
    uint8_t     count;
    uint32_t    last_up;
} cm_key_multi_click_t;

#define CM_KEY_SUBSCRIBE_MULTI_CLICK(keyname, \
                                     pfn, \
                                     p_arg, \
                                     min_time, \
                                     max_time, \
                                     max_interval) \
    { \
        static const cm_key_multi_click_info_t __ev_info = { \
            {CM_KEY_EV_MULTI_CLICK}, \
            min_time, \
            max_time, \
            max_interval, \
            pfn, \
        }; \
        static cm_key_multi_click_t __ev; \
        int                         ret = cm_key_subscribe(keyname, \
                                   (cm_key_ev_t*)&__ev, \
                                   (const cm_key_ev_info_t*)&__ev_info, \
                                   p_arg); \
        CM_ASSERT(ret == 0); \
    }

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the key event
 * \param[in] p_event : Pointer the event memory
 * \return None
 */
void cm_key_event_init(cm_key_ev_t* p_event);

/**
 * \brief Check there has up event need to check
 * \param[in] p_key    : Pointer to the key memory
 * \param[in] cur_time : Current time check
 * \return None
 */
void cm_key_check_up_event(cm_key_t* p_key, uint32_t cur_time);

/**
 * \brief Check there has press event need to check
 * \param[in] p_key    : Pointer to the key memory
 * \param[in] cur_time : Current time check
 * \return None
 */
void cm_key_check_press_event(cm_key_t* p_key, uint32_t cur_time);

/**
 * \brief Dispatch due timer events, including equality at the deadline.
 * \note Unsigned wrap-around comparison assumes elapsed intervals < 2^31 ms.
 * \param[in] p_key    : Pointer to the key memory
 * \param[in] cur_time : Current time check
 * \return None
 */
void cm_key_check_timer_event(cm_key_t* p_key, uint32_t cur_time);

/**
 * \brief Get the next check time need to wait
 * \param[in] p_key    : Pointer to the key memory
 * \return Next check time need to wait
 */
uint32_t cm_key_get_next_time(cm_key_t* p_key);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_KEY_EV_H_
