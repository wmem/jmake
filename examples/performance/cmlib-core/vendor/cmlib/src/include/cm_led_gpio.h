/**
 * \file cm_led_gpio.h
 *
 * \brief GPIO implement LED interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_LED_GPIO_H_
#define __CM_LED_GPIO_H_

#include "cm_led.h"

/** \brief GPIO led configure info */
typedef struct cm_led_gpio_info {
    const char* name;
    int         pin;
    uint8_t     valid_level;
    uint32_t    flags;
} cm_led_gpio_info_t;

/** \brief GPIO LED memory */
typedef struct cm_led_gpio {
    cm_led_t parent;
    int      pin;
    uint8_t  valid_level;
} cm_led_gpio_t;

/** \brief GPIO led configure info */
typedef struct cm_led_double_gpio_info {
    const char* name;
    int         pin_r;
    int         pin_g;
    uint8_t     valid_level;
    uint32_t    flags;
} cm_led_double_gpio_info_t;

/** \brief GPIO LED memory */
typedef struct cm_led_double_gpio {
    cm_led_t parent;
    int      pin_r;
    int      pin_g;
    uint8_t  valid_level;
} cm_led_double_gpio_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the GPIO pin as LED
 * \param[in] p_led       : Pointer to the GPIO led memory
 * \param[in] name        : LED name
 * \param[in] pin         : LED pin
 * \param[in] valid_level : ON level
 * \param[in] gpio_flags  : GPIO flags configure
 * \return 0 Initialize OK
 */
int cm_led_gpio_init(cm_led_gpio_t* p_led,
                     const char*    name,
                     int            pin,
                     uint8_t        valid_level,
                     uint32_t       gpio_flags);

/**
 * \brief Initialize the GPIO array pin as LED
 * \param[in] p_led       : Pointer to the GPIO led array memory
 * \param[in] p_info      : Pointer to the GPIO led array info
 * \param[in] name        : Array count
 * \return 0 Initialize OK
 */
int cm_led_gpio_array_init(cm_led_gpio_t*            p_led,
                           const cm_led_gpio_info_t* p_info,
                           uint16_t                  count);

/**
 * \brief Initialize the GPIO pin as double LED
 * \param[in] p_led       : Pointer to the GPIO led memory
 * \param[in] name        : LED name
 * \param[in] pin_r       : red   LED pin
 * \param[in] pin_g       : green LED pin
 * \param[in] valid_level : ON level
 * \param[in] gpio_flags  : GPIO flags configure
 * \return 0 Initialize OK
 */
int cm_led_double_gpio_init(cm_led_double_gpio_t* p_led,
                            const char*           name,
                            int                   pin_r,
                            int                   pin_g,
                            uint8_t               valid_level,
                            uint32_t              gpio_flags);

/**
 * \brief Initialize the GPIO array pin as double LED
 * \param[in] p_led       : Pointer to the GPIO led array memory
 * \param[in] p_info      : Pointer to the GPIO led array info
 * \param[in] name        : Array count
 * \return 0 Initialize OK
 */
int cm_led_double_gpio_array_init(cm_led_double_gpio_t*            p_led,
                                  const cm_led_double_gpio_info_t* p_info,
                                  uint16_t                         count);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_LED_GPIO_H_
