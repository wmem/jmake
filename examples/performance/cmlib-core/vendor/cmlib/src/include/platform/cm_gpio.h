/**
 * \file cm_gpio.h
 *
 * \brief GPIO interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_GPIO_H_
#define __CM_GPIO_H_

#include "cm_bitops.h"

/* flags 位分配：bit[11:0] 为公共配置，bit[31:12] 由 MSP/BSP 定义。
 * 未定义的公共位仍为保留位；平台不得将其用于私有扩展。 */
#define CM_GPIO_COMMON_MASK 0x00000FFFUL
#define CM_GPIO_MSP_START   12
#define CM_GPIO_MSP_MASK    0xFFFFF000UL

//bit[1:0] direction bits
#define CM_GPIO_DIR_START       0
#define CM_GPIO_DIR_LEN         2
#define CM_GPIO_DIR_CODE(value) CM_SBF((value), CM_GPIO_DIR_START)
#define CM_GPIO_DIR_GET(data) \
    CM_BITS_GET((data), CM_GPIO_DIR_START, CM_GPIO_DIR_LEN)

//bit[4:2] mode bits
#define CM_GPIO_MODE_START       2
#define CM_GPIO_MODE_LEN         3
#define CM_GPIO_MODE_CODE(value) CM_SBF((value), CM_GPIO_MODE_START)
#define CM_GPIO_MODE_GET(data) \
    CM_BITS_GET((data), CM_GPIO_MODE_START, CM_GPIO_MODE_LEN)

//bit[6:5] speed bits
#define CM_GPIO_SPEED_START       5
#define CM_GPIO_SPEED_LEN         2
#define CM_GPIO_SPEED_CODE(value) CM_SBF((value), CM_GPIO_SPEED_START)
#define CM_GPIO_SPEED_GET(data) \
    CM_BITS_GET((data), CM_GPIO_SPEED_START, CM_GPIO_SPEED_LEN)

//bit[8:7] drive bits
#define CM_GPIO_DRIVE_START       7
#define CM_GPIO_DRIVE_LEN         2
#define CM_GPIO_DRIVE_CODE(value) CM_SBF((value), CM_GPIO_DRIVE_START)
#define CM_GPIO_DRIVE_GET(data) \
    CM_BITS_GET((data), CM_GPIO_DRIVE_START, CM_GPIO_DRIVE_LEN)

//GPIO direction
#define CM_GPIO_DIR_INVALID      CM_GPIO_DIR_CODE(0x00)
#define CM_GPIO_INPUT            CM_GPIO_DIR_CODE(0x01)
#define CM_GPIO_OUTPUT_INIT_HIGH CM_GPIO_DIR_CODE(0x02)
#define CM_GPIO_OUTPUT_INIT_LOW  CM_GPIO_DIR_CODE(0x03)

//GPIO mode
#define CM_GPIO_MODE_INVALID CM_GPIO_MODE_CODE(0x00)
#define CM_GPIO_PULLUP       CM_GPIO_MODE_CODE(0x01)
#define CM_GPIO_PULLDOWN     CM_GPIO_MODE_CODE(0x02)
#define CM_GPIO_FLOAT        CM_GPIO_MODE_CODE(0x03)
#define CM_GPIO_OPEN_DRAIN   CM_GPIO_MODE_CODE(0x04)
#define CM_GPIO_PUSH_PULL    CM_GPIO_MODE_CODE(0x05)
#define CM_GPIO_AIN          CM_GPIO_MODE_CODE(0x06)

//GPIO speed
#define CM_GPIO_SPEED_INVALID CM_GPIO_SPEED_CODE(0x00)
#define CM_GPIO_SPEED_HIGH    CM_GPIO_SPEED_CODE(0x01)
#define CM_GPIO_SPEED_LOW     CM_GPIO_SPEED_CODE(0x02)

//GPIO drive
#define CM_GPIO_DRIVE_INVALID CM_GPIO_DRIVE_CODE(0x00)
#define CM_GPIO_DRIVE_HIGH    CM_GPIO_DRIVE_CODE(0x01)
#define CM_GPIO_DRIVE_LOW     CM_GPIO_DRIVE_CODE(0x02)

//Common configure
#define CM_GPIO_CMCFG_OUT_HIGH (CM_GPIO_OUTPUT_INIT_HIGH)
#define CM_GPIO_CMCFG_OUT_LOW  (CM_GPIO_OUTPUT_INIT_LOW)
#define CM_GPIO_CMCFG_OUT_HIGH_OD \
    (CM_GPIO_OUTPUT_INIT_HIGH | CM_GPIO_OPEN_DRAIN)
#define CM_GPIO_CMCFG_OUT_LOW_OD (CM_GPIO_OUTPUT_INIT_LOW | CM_GPIO_OPEN_DRAIN)

#define CM_GPIO_CMCFG_IN_PULLUP   (CM_GPIO_INPUT | CM_GPIO_PULLUP)
#define CM_GPIO_CMCFG_IN_PULLDOWN (CM_GPIO_INPUT | CM_GPIO_PULLDOWN)
#define CM_GPIO_CMCFG_IN_FLOAT    (CM_GPIO_INPUT | CM_GPIO_FLOAT)
#define CM_GPIO_CMCFG_IN_AIN      (CM_GPIO_INPUT | CM_GPIO_AIN)

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Configure pin
 * \param[in] pin   : pin number
 * \param[in] flags : Configure option
 * \return 0 Configure OK
 */
int cm_gpio_pin_cfg(int pin, uint32_t flags);

/**
 * \brief Get the pin input state
 * \param[in] pin   : pin number
 * \return Pin input state
 */
int cm_gpio_get(int pin);

/**
 * \brief Get the pin out state
 * \param[in] pin   : pin number
 * \return Pin out state
 */
int cm_gpio_out_get(int pin);

/**
 * \brief Set the pin state
 * \param[in] pin   : pin number
 * \param[in] value : 0 or 1
 * \retval 0 Set pin state OK
 */
int cm_gpio_set(int pin, uint8_t value);

/**
 * \brief Toggle the pin state
 * \param[in] pin   : pin number
 * \retval 0 Toggle pin state OK
 */
int cm_gpio_toggle(int pin);

/**
 * \name Interrupt Trigger
 * @{
 */
typedef enum cm_gpio_trigger {
    CM_GPIO_TRIGGER_HIGH       = 1,
    CM_GPIO_TRIGGER_LOW        = 2,
    CM_GPIO_TRIGGER_RISE       = 3,
    CM_GPIO_TRIGGER_FALL       = 4,
    CM_GPIO_TRIGGER_BOTH_EDGES = 5,
} cm_gpio_trigger_t;

typedef enum cm_gpio_int_pro {
    CM_GPIO_INT_HIGH   = 0,
    CM_GPIO_INT_MIDDLE = 1,
    CM_GPIO_INT_LOW    = 2,
} cm_gpio_int_pro_t;

/** @} */

/**
 * \brief Enable the pin interrupt
 * \param[in] pin         : Pin number
 * \param[in] trigger     : Interrupt trigger
 * \param[in] pro         : Interrupt priority
 * \param[in] hi_accuracy : Interrupt accuracy
 * \param[in] pfn_int     : Callback then interrupt happen
 * \param[in] p_arg       : Callback argument
 * \return 0 Enable OK
 */
int cm_gpio_int_enable(int               pin,
                       cm_gpio_trigger_t trigger,
                       cm_gpio_int_pro_t pro,
                       uint8_t           hi_accuracy,
                       void              (*pfn_int)(void*),
                       void*             p_arg);

/**
 * \brief Disable the pin interrupt
 * \param[in] pin     : Pin number
 * \return 0 Disable OK
 */
int cm_gpio_int_disable(int pin);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_GPIO_H_
