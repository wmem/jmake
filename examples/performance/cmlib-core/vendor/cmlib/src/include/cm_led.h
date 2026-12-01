/**
 * \file cm_led.h
 *
 * \brief LED interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_LED_H_
#define __CM_LED_H_

#include "cm_obj.h"
#include "cm_export.h"

/** \brief Execute forever */
#define CM_LED_EXE_FOREVER 0xFFFF

/** \brief LED show */
typedef struct cm_led_show {
    uint32_t color;
    uint16_t time;
} cm_led_show_t;

/** \brief LED action */
typedef struct cm_led_action {
    const char*          name;
    const cm_led_show_t* p_show_list;
    uint16_t             show_count;
} cm_led_action_t;

/** \brief Define LED show */
#define LED_SHOW_DEF(name) const cm_led_show_t __led_shows_##name[]

/** \brief Define LED action */
#define LED_ACTION_DEF(shows, name) \
    const CM_EXPORT_VAR(cm_led_action_t, name, led_action) = { \
        #name, \
        __led_shows_##shows, \
        CM_ARRAY_COUNT(__led_shows_##shows), \
    }

/*
 LED_SHOW_DEF(green_point_flash) = {
    {CM_LED_COLOR_GREEN, 100},
    {CM_LED_COLOR_GREEN, 1400}
};
LED_ACTION_DEF(green_point_flash);
*/

/** \brief LED user */
typedef struct cm_led_user {
    uint8_t                user_id;
    uint8_t                active;
    uint16_t               cur_exe;
    uint16_t               exe_count;
    uint16_t               cur_show;
    const cm_led_action_t* p_action;
    void*                  p_arg;
    cm_voidp_pfn_t         pfn_complete;
} cm_led_user_t;

/** \brief LED user info */
typedef struct cm_led_user_info {
    const char*    name;
    cm_led_user_t* p_user;
    const uint8_t* user_list;
    uint16_t       count;
} cm_led_user_info_t;

/** \brief Defile led user info */
#define CM_LED_USERS(name, ...) \
    static const uint8_t __##name##_users[] = { \
        __VA_ARGS__, \
    }; \
    static cm_led_user_t __led_user_##name[CM_ARRAY_COUNT(__##name##_users)]; \
    const CM_EXPORT_VAR(cm_led_user_info_t, name, led_users) = { \
        #name, \
        __led_user_##name, \
        __##name##_users, \
        CM_ARRAY_COUNT(__##name##_users), \
    }

/** \brief LED driver interface */
typedef struct cm_led_driver {
    void (*pfn_init)(void* p_arg);
    void (*pfn_color)(void* p_arg, uint32_t color);
} cm_led_driver_t;

/** \brief LED define */
typedef struct cm_led {
    cm_obj_t  obj;
    cm_list_t led_node;
    cm_list_t act_node;

    int8_t         cur_index;
    cm_led_user_t* p_user_list;
    uint8_t        user_count;

    const char*            name;
    const cm_led_driver_t* p_driver;
    void*                  p_arg;

    uint32_t time;
    uint32_t color;
} cm_led_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Register a led device
 * \param[in] p_led : Pointer to the led memory
 * \param[in] name  : LED name
 * \param[in] p_drv : LED driver interface
 * \param[in] p_arg : LED driver argument
 * \return 0 Register LED OK
 */
int cm_led_register(cm_led_t*              p_led,
                    const char*            name,
                    const cm_led_driver_t* p_drv,
                    void*                  p_arg);

/**
 * \brief Find a led device by name
 * \param[in] name : LED device name
 * \return !NULL,  Pointer to the led memory
 */
cm_led_t* cm_led_find(const char* name);

/**
 * \brief Change led color
 * \param[in] p_led   : Pointer to the led memory
 * \param[in] color   : LED color
 * \return None
 */
void cm_led_set(cm_led_t* p_led, uint32_t color);

/**
 * \brief Get the color
 * \param[in] p_led   : Pointer to the led memory
 * \return Color data
 */
uint32_t cm_led_get(cm_led_t* p_led);

/**
 * \brief Toggle the led
 * \param[in] p_led   : Pointer to the led memory
 * \return None
 */
void cm_led_toggle(cm_led_t* p_led);

/**
 * \brief Get user index in led device
 * \param[in] p_led   : Pointer to the led memory
 * \param[in] user_id : User id
 * \return user index in led device
 */
int8_t cm_led_user_find(cm_led_t* p_led, uint8_t user_id);

/**
 * \brief Find a led action by name
 * \param[in] name : Action name
 * \return !NULL Pointer to led action
 */
const cm_led_action_t* cm_led_action_find(const char* name);

/**
 * \brief Start a action
 * \param[in] p_led        : Pointer to the led memory
 * \param[in] user_index   : User index in led device
 * \param[in] p_action     : Pointer to LED action
 * \param[in] exe_count    : Execute count
 * \param[in] pfn_complete : Callback when more than Execute count
 * \param[in] p_arg        : Callback argument
 * \return 0 Start OK
 */
int cm_led_start(cm_led_t*              p_led,
                 int8_t                 user_index,
                 const cm_led_action_t* p_action,
                 uint16_t               exe_count,
                 cm_voidp_pfn_t         pfn_complete,
                 void*                  p_arg);
#define cm_led_user_start(p_led, \
                          user_id, \
                          p_action, \
                          exe_count, \
                          pfn_complete, \
                          parg) \
    cm_led_start(p_led, \
                 cm_led_user_find(p_led, user_id), \
                 p_action, \
                 exe_count, \
                 pfn_complete, \
                 parg)

#define cm_led_user_start_forever(p_led, user_id, p_action) \
    cm_led_user_start(p_led, \
                      user_id, \
                      p_action, \
                      CM_LED_EXE_FOREVER, \
                      CM_NULL, \
                      CM_NULL)

#define cm_led_user_start_for_count(p_led, user_id, p_action, exe_count) \
    cm_led_user_start(p_led, user_id, p_action, exe_count, CM_NULL, CM_NULL)

/**
 * \brief stop user action
 * \param[in] p_led    : Pointer to the led memory
 * \param[in] index    : User index in led device
 * \return 0 Stop OK
 */
int cm_led_stop(cm_led_t* p_led, int8_t index);
#define cm_led_user_stop(p_led, user_id) \
    cm_led_stop(p_led, cm_led_user_find(p_led, user_id))

/**
 * \brief Initialize the LED Job
 * \param[in] stack_size : Thread stack size
 * \param[in] priority   : Thread Priority
* \return 0 Initialize OK
*/
int cm_led_job_init(uint16_t stack_size, int priority);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_LED_H_
