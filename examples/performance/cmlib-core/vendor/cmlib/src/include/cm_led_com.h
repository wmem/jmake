/**
 * \file cm_led_com.h
 *
 * \brief Communication LED interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_LED_COM_H_
#define __CM_LED_COM_H_

#include "cm_led.h"

/** \brief Communication LED define */
typedef struct cm_led_com {
    cm_led_t*              p_led;
    const cm_led_action_t* p_action;
    int8_t                 index;
    uint16_t               count;
    uint8_t                show;
} cm_led_com_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Communication led initialize
 * \param[in] p_led  : Pointer to led memory
 * \param[in] led    : LED name
 * \param[in] action : Action name
 * \param[in] user   : Who operate the led
 * \return 0 Initialize OK
 */
int cm_led_com_init(cm_led_com_t* p_led,
                    const char*   led,
                    const char*   action,
                    uint8_t       user);

/**
 * \brief Update the LED action
 * \param[in] p_led : Pointer to led memory
 * \param[in] count : Update count
 * \return None
 */
void cm_led_com_update(cm_led_com_t* p_led, uint8_t count);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_LED_COM_H_
